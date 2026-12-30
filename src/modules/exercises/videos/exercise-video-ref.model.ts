import {
  BelongsTo,
  Column,
  CreatedAt,
  DataType,
  Default,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
  UpdatedAt,
} from "sequelize-typescript";
import { UserModel } from "../../users/user.model";
import { ExerciseModel } from "../exercise.model";

export const EXERCISE_VIDEO_STATUSES = ["PROPOSED", "APPROVED", "REJECTED", "BROKEN"] as const;
export type ExerciseVideoStatus = (typeof EXERCISE_VIDEO_STATUSES)[number];

/** Vídeo de YouTube propuesto para un ejercicio. Solo `APPROVED` llega a las apps. */
@Table({ tableName: "exercise_video_refs", schema: "training", underscored: true, timestamps: true })
export class ExerciseVideoRefModel extends Model {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @ForeignKey(() => ExerciseModel)
  @Column({ type: DataType.UUID, allowNull: false, field: "ejercicio_id" })
  declare exerciseId: string;

  @Column({ type: DataType.STRING(11), allowNull: false, field: "video_id" })
  declare videoId: string;

  @Column({ type: DataType.STRING(300), allowNull: true })
  declare title: string | null;

  @Column({ type: DataType.STRING(40), allowNull: true, field: "channel_id" })
  declare channelId: string | null;

  @Column({ type: DataType.STRING(160), allowNull: false, field: "channel_name" })
  declare channelName: string;

  @Column({ type: DataType.STRING(300), allowNull: false, field: "channel_url" })
  declare channelUrl: string;

  @Column({ type: DataType.STRING(2), allowNull: false })
  declare language: "es" | "en";

  @Column({ type: DataType.INTEGER, allowNull: true, field: "start_seconds" })
  declare startSeconds: number | null;

  @Column({ type: DataType.INTEGER, allowNull: true, field: "end_seconds" })
  declare endSeconds: number | null;

  @Default(100)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare priority: number;

  @Default("PROPOSED")
  @Column({ type: DataType.STRING(16), allowNull: false })
  declare status: ExerciseVideoStatus;

  @ForeignKey(() => UserModel)
  @Column({ type: DataType.UUID, allowNull: true, field: "proposed_by" })
  declare proposedBy: string | null;

  @ForeignKey(() => UserModel)
  @Column({ type: DataType.UUID, allowNull: true, field: "approved_by" })
  declare approvedBy: string | null;

  @Column({ type: DataType.DATE, allowNull: true, field: "approved_at" })
  declare approvedAt: Date | null;

  @Column({ type: DataType.STRING(300), allowNull: true, field: "rejected_reason" })
  declare rejectedReason: string | null;

  @Column({ type: DataType.DATE, allowNull: true, field: "verified_at" })
  declare verifiedAt: Date | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true, field: "made_for_kids" })
  declare madeForKids: boolean | null;

  @BelongsTo(() => ExerciseModel)
  declare exercise?: ExerciseModel;

  @CreatedAt
  @Column({ field: "created_at" })
  declare createdAt: Date;

  @UpdatedAt
  @Column({ field: "updated_at" })
  declare updatedAt: Date;
}
