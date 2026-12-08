import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// What happened, as a heading and a sentence. The server sends the facts.
({String title, String body}) notificationText(
  BuildContext context,
  NotificationDto notification,
) {
  final l10n = AppLocalizations.of(context);
  final format = context.format;
  final NotificationDto(:type, :product, :actorName, :note, :date) =
      notification;
  final name = actorName ?? '';
  final quantity = switch ((notification.quantity, notification.unit)) {
    (final num amount, final String unit) => format.quantity(amount, unit),
    _ => '',
  };
  final day = date == null ? '' : format.day(parseDay(date));

  final (title, body) = switch (type) {
    NotificationType.supplyRequestReceived => (
      l10n.notificationSupplyRequestReceived,
      l10n.notificationSupplyRequestReceivedBody(
        name: name,
        quantity: quantity,
        product: product,
      ),
    ),
    NotificationType.offerRequestReceived => (
      l10n.notificationOfferRequestReceived,
      l10n.notificationOfferRequestReceivedBody(
        name: name,
        quantity: quantity,
        product: product,
      ),
    ),
    NotificationType.requestAccepted => (
      l10n.notificationRequestAccepted,
      l10n.notificationRequestAcceptedBody(
        name: name,
        quantity: quantity,
        product: product,
      ),
    ),
    NotificationType.requestRejected => (
      l10n.notificationRequestRejected,
      l10n.notificationRequestRejectedBody(
        name: name,
        quantity: quantity,
        product: product,
      ),
    ),
    NotificationType.requestClosed => (
      l10n.notificationRequestClosed,
      l10n.notificationRequestClosedBody(
        name: name,
        quantity: quantity,
        product: product,
      ),
    ),
    NotificationType.orderCancelled => (
      l10n.notificationOrderCancelled,
      l10n.notificationOrderCancelledBody(
        name: name,
        quantity: quantity,
        product: product,
      ),
    ),
    NotificationType.supplyCancelled => (
      l10n.notificationSupplyCancelled,
      l10n.notificationSupplyCancelledBody(
        name: name,
        quantity: quantity,
        product: product,
      ),
    ),
    NotificationType.partCancelled => (
      l10n.notificationPartCancelled,
      l10n.notificationPartCancelledBody(
        name: name,
        quantity: quantity,
        product: product,
      ),
    ),
    NotificationType.cropFailed => (
      l10n.notificationCropFailed,
      l10n.notificationCropFailedBody(
        name: name,
        quantity: quantity,
        product: product,
      ),
    ),
    NotificationType.cropShort => (
      l10n.notificationCropShort,
      l10n.notificationCropShortBody(
        name: name,
        quantity: quantity,
        product: product,
      ),
    ),
    NotificationType.delivered => (
      l10n.notificationDelivered,
      l10n.notificationDeliveredBody(
        name: name,
        quantity: quantity,
        product: product,
      ),
    ),
    NotificationType.received => (
      l10n.notificationReceived,
      l10n.notificationReceivedBody(
        name: name,
        quantity: quantity,
        product: product,
      ),
    ),
    NotificationType.orderDue => (
      l10n.notificationOrderDue,
      l10n.notificationOrderDueBody(
        quantity: quantity,
        product: product,
        day: day,
      ),
    ),
    NotificationType.deliveryDue => (
      l10n.notificationDeliveryDue,
      l10n.notificationDeliveryDueBody(
        name: name,
        quantity: quantity,
        product: product,
        day: day,
      ),
    ),
    NotificationType.harvestDue => (
      l10n.notificationHarvestDue,
      l10n.notificationHarvestDueBody(product: product, day: day),
    ),
    NotificationType.stockExpiring => (
      l10n.notificationStockExpiring,
      l10n.notificationStockExpiringBody(
        quantity: quantity,
        product: product,
        day: day,
      ),
    ),
    // A kind added since this version of the app.
    _ => (l10n.notificationOther, product),
  };
  return (
    title: title,
    body: note == null
        ? body
        : l10n.notificationWithReason(what: body, reason: note),
  );
}
