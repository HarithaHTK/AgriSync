import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/widgets.dart';

StatusChip demandStatusChip(AppLocalizations l10n, DemandStatus status) {
  final (label, tone) = switch (status) {
    DemandStatus.pending => (l10n.demandNotSupplied, StatusTone.neutral),
    DemandStatus.partial => (l10n.demandPartly, StatusTone.warning),
    DemandStatus.fulfilled => (l10n.demandFulfilled, StatusTone.success),
    DemandStatus.over => (l10n.demandOver, StatusTone.danger),
    _ => (status.toJson(), StatusTone.neutral),
  };
  return StatusChip(label: label, tone: tone);
}

StatusChip supplyStatusChip(AppLocalizations l10n, SupplyStatus status) {
  final (label, tone) = switch (status) {
    SupplyStatus.pending => (l10n.supplyPending, StatusTone.neutral),
    SupplyStatus.agreed => (l10n.supplyAgreed, StatusTone.info),
    SupplyStatus.supplied => (l10n.supplySupplied, StatusTone.success),
    SupplyStatus.cancelled => (l10n.requestCancelled, StatusTone.danger),
    _ => (status.toJson(), StatusTone.neutral),
  };
  return StatusChip(label: label, tone: tone);
}

/// The day, or the days, a demand is needed.
String demandWhen(BuildContext context, Demand demand) {
  final format = context.format;
  final start = format.day(parseDay(demand.periodStart));
  if (demand.periodEnd == demand.periodStart) return start;
  return AppLocalizations.of(context)
      .dateRange(start: start, end: format.day(parseDay(demand.periodEnd)));
}
