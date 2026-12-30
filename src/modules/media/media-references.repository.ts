import { Injectable } from "@nestjs/common";
import { QueryTypes, Transaction } from "sequelize";
import { Sequelize } from "sequelize-typescript";

/**
 * Refcount de un binario almacenado.
 *
 * `LocalStorageAdapter` nombra los ficheros por SHA-256 del contenido: dos
 * usuarios que suben el MISMO binario comparten `storageKey` y, por tanto,
 * comparten el fichero en disco. Borrar la fila propia y el fichero sin mirar
 * quién más lo referencia rompe el media de otra cuenta.
 *
 * Por eso ninguna ruta de borrado puede llamar directamente a
 * `MediaStorageProvider.remove`: primero hay que preguntar aquí.
 *
 * La consulta cubre TODAS las tablas que guardan medios servidos por nuestro
 * almacenamiento, no solo las que hoy borran:
 *
 * | Tabla                    | Columna(s)                        | Forma      |
 * |--------------------------|-----------------------------------|------------|
 * | `profile.stories`        | `storage_key`, `thumbnail_key`    | clave      |
 * | `profile.photos`         | `storage_key`                     | clave      |
 * | `chat.messages`          | `media_key`                       | clave      |
 * | `moderation.chat_message_evidence` | `media_key`             | clave      |
 * | `social.reels`           | `storage_key`                     | clave      |
 * | `social.photo_verifications` | `selfie_storage_key`          | clave      |
 * | `community.content_comments` | `adjunto_url`                 | URL        |
 * | `media.files`            | `storage_url`                     | URL        |
 * | `training.exercise_media`| `url`, `thumbnail_url`            | URL        |
 * | `facilities.branches`    | `cover_image_url`, `gallery_image_urls` | URL  |
 * | `directory.entities`     | `logo_url`, `cover_url`, `gallery` | URL       |
 * | `directory.entity_plans` | `media_urls`                      | URL        |
 * | `business.kyc_documents` | `storage_key`                     | clave      |
 * | `directory.payment_orders` | `receipt_private_key`           | clave      |
 * | `directory.entity_payment_configs` | `qr_private_key`        | clave      |
 *
 * Las tablas que solo guardan la URL pública (no la clave) se comparan por
 * sufijo exacto `"/<clave>"` con `right()`, nunca con `LIKE`: la clave viaja
 * como valor y no puede aportar comodines.
 */
@Injectable()
export class MediaReferencesRepository {
  constructor(private readonly sequelize: Sequelize) {}

  /**
   * Bloqueo consultivo por clave de almacenamiento, dentro de la transacción
   * que lo pide (`pg_advisory_xact_lock` se libera solo al commit/rollback).
   *
   * Serializa "borra tu fila y cuenta las que quedan" entre procesos. Sin él,
   * dos borrados simultáneos del mismo fichero se leen mutuamente como
   * "todavía referenciado" (READ COMMITTED no ve el DELETE ajeno sin
   * confirmar), ambos se abstienen de borrar el fichero y el binario queda
   * huérfano para siempre.
   */
  async lockStorageKey(
    storageKey: string,
    transaction: Transaction,
  ): Promise<void> {
    await this.sequelize.query(
      "SELECT pg_advisory_xact_lock(hashtext(:storageKey))",
      { replacements: { storageKey }, transaction },
    );
  }

  /**
   * `true` si alguna fila sigue apuntando al binario. `EXISTS` sobre un
   * `UNION ALL` corta en la primera coincidencia: no cuenta de más.
   */
  async isReferenced(
    storageKey: string,
    transaction?: Transaction,
  ): Promise<boolean> {
    const urlSuffix = `/${storageKey}`;
    const rows = await this.sequelize.query<{ referenced: boolean }>(
      `SELECT EXISTS (
                SELECT 1 FROM profile.stories WHERE storage_key = :storageKey OR thumbnail_key = :storageKey
                 UNION ALL
                SELECT 1 FROM profile.photos WHERE storage_key = :storageKey
                 UNION ALL
                SELECT 1 FROM chat.messages WHERE media_key = :storageKey
                 UNION ALL
                SELECT 1 FROM moderation.chat_message_evidence WHERE media_key = :storageKey
                 UNION ALL
                SELECT 1 FROM social.reels WHERE storage_key = :storageKey
                 UNION ALL
                SELECT 1 FROM social.photo_verifications WHERE selfie_storage_key = :storageKey
                 UNION ALL
                SELECT 1 FROM community.content_comments
                 WHERE adjunto_url IS NOT NULL
                   AND right(adjunto_url, :suffixLength) = :urlSuffix
                 UNION ALL
                SELECT 1 FROM media.files
                 WHERE storage_url IS NOT NULL
                   AND right(storage_url, :suffixLength) = :urlSuffix
                 UNION ALL
                SELECT 1 FROM training.exercise_media
                 WHERE right(url, :suffixLength) = :urlSuffix
                    OR (thumbnail_url IS NOT NULL
                        AND right(thumbnail_url, :suffixLength) = :urlSuffix)
                 UNION ALL
                SELECT 1 FROM facilities.branches
                 WHERE (cover_image_url IS NOT NULL
                        AND right(cover_image_url, :suffixLength) = :urlSuffix)
                    OR EXISTS (
                         SELECT 1 FROM unnest(gallery_image_urls) AS gallery(image_url)
                          WHERE right(gallery.image_url, :suffixLength) = :urlSuffix
                       )
                 UNION ALL
                SELECT 1 FROM directory.entities
                 WHERE (logo_url IS NOT NULL AND right(logo_url, :suffixLength) = :urlSuffix)
                    OR (cover_url IS NOT NULL AND right(cover_url, :suffixLength) = :urlSuffix)
                    OR EXISTS (
                         SELECT 1 FROM jsonb_array_elements_text(gallery) AS gallery(image_url)
                          WHERE right(gallery.image_url, :suffixLength) = :urlSuffix
                       )
                 UNION ALL
                SELECT 1 FROM directory.entity_plans
                 WHERE EXISTS (
                         SELECT 1 FROM jsonb_array_elements_text(media_urls) AS media(url)
                          WHERE right(media.url, :suffixLength) = :urlSuffix
                       )
              ) AS referenced`,
      {
        type: QueryTypes.SELECT,
        replacements: {
          storageKey,
          urlSuffix,
          suffixLength: urlSuffix.length,
        },
        transaction,
      },
    );

    if (rows[0]?.referenced === true) return true;
    if (await this.isPaymentEvidenceReferenced(storageKey, transaction)) return true;
    return this.isKycDocumentReferenced(storageKey, transaction);
  }

  /**
   * Payment receipts and QRs (ADR-0024), probed only while their columns
   * exist: rolling back the orders migration queues the files on
   * `media.release`, and those jobs drain after the columns are gone.
   */
  private async isPaymentEvidenceReferenced(storageKey: string, transaction?: Transaction): Promise<boolean> {
    const [columns] = await this.sequelize.query<{ present: number }>(
      `SELECT count(*)::int AS present FROM information_schema.columns
        WHERE table_schema = 'directory'
          AND ((table_name = 'payment_orders' AND column_name = 'receipt_private_key')
            OR (table_name = 'entity_payment_configs' AND column_name = 'qr_private_key'))`,
      { type: QueryTypes.SELECT, transaction },
    );
    if (columns?.present !== 2) return false;
    const [row] = await this.sequelize.query<{ referenced: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM directory.payment_orders WHERE receipt_private_key = :storageKey
          UNION ALL
         SELECT 1 FROM directory.entity_payment_configs WHERE qr_private_key = :storageKey
       ) AS referenced`,
      { type: QueryTypes.SELECT, replacements: { storageKey }, transaction },
    );
    return row?.referenced === true;
  }

  /**
   * KYC documents (ADR-0021), probed apart and only while the table exists:
   * rolling back its migration queues the remaining files on `media.release`,
   * and those jobs must drain after the table is gone.
   */
  private async isKycDocumentReferenced(storageKey: string, transaction?: Transaction): Promise<boolean> {
    const [table] = await this.sequelize.query<{ present: boolean }>(
      "SELECT to_regclass('business.kyc_documents') IS NOT NULL AS present",
      { type: QueryTypes.SELECT, transaction },
    );
    if (table?.present !== true) return false;
    const [row] = await this.sequelize.query<{ referenced: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM business.kyc_documents WHERE storage_key = :storageKey) AS referenced",
      { type: QueryTypes.SELECT, replacements: { storageKey }, transaction },
    );
    return row?.referenced === true;
  }
}
