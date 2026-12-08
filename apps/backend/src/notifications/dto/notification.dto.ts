import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsOptional, IsUUID } from "class-validator";
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_TARGETS,
  NOTIFICATION_TYPES,
  type NotificationCategoryName,
  type NotificationTargetName,
  type NotificationTypeName,
} from "../notification-types.js";

export class NotificationDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ enum: NOTIFICATION_TYPES, enumName: "NotificationType" })
  type: NotificationTypeName;

  @ApiProperty({ enum: NOTIFICATION_CATEGORIES, enumName: "NotificationCategory" })
  category: NotificationCategoryName;

  @ApiProperty({ enum: NOTIFICATION_TARGETS, enumName: "NotificationTarget", nullable: true, description: "What it opens." })
  target: NotificationTargetName | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true })
  targetId: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The other side, by name. Null for reminders." })
  actorName: string | null;

  @ApiProperty({ example: "Tomatoes" })
  product: string;

  @ApiProperty({ type: Number, nullable: true })
  quantity: number | null;

  @ApiProperty({ type: String, nullable: true, example: "kg" })
  unit: string | null;

  @ApiProperty({ type: String, format: "date", nullable: true, description: "Delivery, harvest or best-before day." })
  date: string | null;

  @ApiProperty({ type: String, nullable: true, description: "Why, when the other side said." })
  note: string | null;

  @ApiProperty()
  read: boolean;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}

export class NotificationPageDto {
  @ApiProperty({ type: [NotificationDto], description: "Newest first." })
  items: NotificationDto[];

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Pass as `before` for older ones; null at the end." })
  nextBefore: string | null;
}

export class UnreadCountDto {
  @ApiProperty()
  unread: number;
}

export class NotificationSettingDto {
  @ApiProperty({ enum: NOTIFICATION_CATEGORIES, enumName: "NotificationCategory" })
  category: NotificationCategoryName;

  @ApiProperty()
  enabled: boolean;
}

export class NotificationSettingsDto {
  @ApiProperty({ type: [NotificationSettingDto] })
  categories: NotificationSettingDto[];
}

export class UpdateNotificationSettingDto {
  @ApiProperty({ enum: NOTIFICATION_CATEGORIES, enumName: "NotificationCategory" })
  @IsIn(NOTIFICATION_CATEGORIES, { message: "Choose a notification category." })
  category: NotificationCategoryName;

  @ApiProperty()
  @IsBoolean({ message: "Say whether it is on or off." })
  enabled: boolean;
}

export class ListNotificationsQueryDto {
  @ApiPropertyOptional({ format: "uuid", description: "The `nextBefore` of the previous page." })
  @IsOptional()
  @IsUUID()
  before?: string;
}
