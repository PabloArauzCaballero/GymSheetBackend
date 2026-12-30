import { Column, CreatedAt, DataType, Default, ForeignKey, Model, PrimaryKey, Table } from "sequelize-typescript";
import { MediaStorageProviderName } from "../media/media-storage.port";
import { UserModel } from "../users/user.model";
import type { StoryAudienceMode } from "./story-audience.policy";

export type StoryMediaType = "image" | "video";

/** Foto o video efímero, visible 24h. Independiente de `profile.photos` (galería permanente). */
@Table({ tableName: "stories", schema: "profile", underscored: true, timestamps: false })
export class StoryModel extends Model {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @ForeignKey(() => UserModel)
  @Column({ type: DataType.UUID, allowNull: false, field: "user_id" })
  declare userId: string;

  /** Optional upload idempotency key, scoped to the author. */
  @Column({ type: DataType.UUID, allowNull: true, field: "upload_request_id" })
  declare uploadRequestId: string | null;

  /** SHA-256 of the uploaded bytes; compared on idempotent replays. */
  @Column({ type: DataType.STRING(64), allowNull: true, field: "upload_content_hash" })
  declare uploadContentHash: string | null;

  @Column({ type: DataType.STRING(60), allowNull: false, field: "tenant_id" })
  declare tenantId: string;

  @Column({ type: DataType.TEXT, allowNull: false, field: "media_url" })
  declare mediaUrl: string;

  @Column({ type: DataType.STRING(20), allowNull: false, field: "storage_provider" })
  declare storageProvider: MediaStorageProviderName;

  @Column({ type: DataType.TEXT, allowNull: false, field: "storage_key" })
  declare storageKey: string;

  /** Thumbnail written at upload (`image/webp`); NULL until generated (lazy backfill for older rows and videos). */
  @Column({ type: DataType.TEXT, allowNull: true, field: "thumbnail_key" })
  declare thumbnailKey: string | null;

  @Default("ALL_CONNECTIONS")
  @Column({ type: DataType.STRING(24), allowNull: false, field: "audience_mode" })
  declare audienceMode: StoryAudienceMode;

  @Column({ type: DataType.STRING(10), allowNull: false, field: "media_type" })
  declare mediaType: StoryMediaType;

  /** Pie de foto opcional; nulo cuando la story no lleva texto. */
  @Column({ type: DataType.STRING(200), allowNull: true, field: "caption" })
  declare caption: string | null;

  @CreatedAt
  @Column({ field: "created_at" })
  declare createdAt: Date;

  @Column({ type: DataType.DATE, allowNull: false, field: "expires_at" })
  declare expiresAt: Date;

  /**
   * Moderation: the row stops being served; while it exists, its file stays
   * referenced and is never released (evidence hold, ADR-0017).
   * Nulo es lo normal; una fecha significa retirada y revisable.
   */
  @Column({ type: DataType.DATE, allowNull: true, field: "hidden_at" })
  declare hiddenAt: Date | null;

  /** Nulo cuando la retiró el umbral automático y no una persona. */
  @Column({ type: DataType.UUID, allowNull: true, field: "hidden_by_user_id" })
  declare hiddenByUserId: string | null;

  @Column({ type: DataType.STRING(30), allowNull: true, field: "hidden_reason" })
  declare hiddenReason: string | null;

  /**
   * Its author deleted it while a report on it was open: hidden from everyone,
   * the author included, and kept with its file as evidence until the reports
   * close (see migration 202611190101).
   */
  @Column({ type: DataType.DATE, allowNull: true, field: "author_deleted_at" })
  declare authorDeletedAt: Date | null;
}
