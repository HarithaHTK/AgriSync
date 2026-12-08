import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/order_state.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';

StatusChip orderStatusChip(AppLocalizations l10n, SellerOrderStatus status) {
  final (label, tone) = switch (status) {
    SellerOrderStatus.inProgress => (l10n.orderInProgress, StatusTone.info),
    SellerOrderStatus.ready => (l10n.orderReady, StatusTone.warning),
    SellerOrderStatus.delivered => (l10n.orderDelivered, StatusTone.success),
    SellerOrderStatus.cancelled => (l10n.requestCancelled, StatusTone.neutral),
    _ => (status.toJson(), StatusTone.neutral),
  };
  return StatusChip(label: label, tone: tone);
}

/// Why an open order is in trouble, or null.
({StatusChip chip, String explanation})? orderRisk(
  AppLocalizations l10n,
  SellerOrder order,
) {
  if (!isOpenOrder(order)) return null;
  final (String, String)? risk;
  if (isUnwanted(order)) {
    risk = (
      l10n.orderNotWanted,
      order.buyerPieceStatus == null
          ? l10n.orderBuyerCancelledHelp
          : l10n.orderPieceCancelledHelp,
    );
  } else {
    risk = switch (order.planRisk) {
      null => null,
      SellerOrderPlanRisk.failed => (l10n.cropFailed, l10n.orderCropFailedHelp),
      SellerOrderPlanRisk.shortfall => (
        l10n.harvestShort,
        l10n.orderHarvestShortHelp,
      ),
      _ => (l10n.dealAtRisk, l10n.dealAtRiskHelp),
    };
  }
  if (risk == null) return null;
  return (
    chip: StatusChip(label: risk.$1, tone: StatusTone.danger),
    explanation: risk.$2,
  );
}
