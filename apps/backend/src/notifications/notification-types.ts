/** What a notification can be about. Pure, for the unit tests. */

export const NOTIFICATION_CATEGORIES = ["NEW_REQUEST", "ANSWER", "ORDER_CHANGE", "CROP_PROBLEM", "DELIVERY", "REMINDER"] as const;
export type NotificationCategoryName = (typeof NOTIFICATION_CATEGORIES)[number];

const CATEGORY_OF = {
  SUPPLY_REQUEST_RECEIVED: "NEW_REQUEST",
  OFFER_REQUEST_RECEIVED: "NEW_REQUEST",
  REQUEST_ACCEPTED: "ANSWER",
  REQUEST_REJECTED: "ANSWER",
  REQUEST_CLOSED: "ANSWER",
  ORDER_CANCELLED: "ORDER_CHANGE",
  SUPPLY_CANCELLED: "ORDER_CHANGE",
  PART_CANCELLED: "ORDER_CHANGE",
  CROP_FAILED: "CROP_PROBLEM",
  CROP_SHORT: "CROP_PROBLEM",
  DELIVERED: "DELIVERY",
  RECEIVED: "DELIVERY",
  ORDER_DUE: "REMINDER",
  DELIVERY_DUE: "REMINDER",
  HARVEST_DUE: "REMINDER",
  STOCK_EXPIRING: "REMINDER",
} as const satisfies Record<string, NotificationCategoryName>;

export type NotificationTypeName = keyof typeof CATEGORY_OF;
export const NOTIFICATION_TYPES = Object.keys(CATEGORY_OF) as NotificationTypeName[];
export const categoryOf = (type: NotificationTypeName): NotificationCategoryName => CATEGORY_OF[type];

/** What a notification opens. The client maps it to a screen, if it has one. */
export const NOTIFICATION_TARGETS = [
  "REQUEST_RECEIVED",
  "MY_REQUEST",
  "ORDER",
  "DEMAND",
  "OFFER",
  "CROP",
  "STOCK_LOT",
  "INCOMING",
] as const;
export type NotificationTargetName = (typeof NOTIFICATION_TARGETS)[number];

/** Reminders look this many days ahead of today. */
export const DUE_DAYS = 1;
export const HARVEST_DUE_DAYS = 3;
/** Notifications are deleted after this many days. */
export const KEPT_DAYS = 90;
