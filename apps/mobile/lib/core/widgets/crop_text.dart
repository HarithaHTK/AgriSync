import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/widgets.dart';

String cropStatusLabel(AppLocalizations l10n, ProducePlanStatus status) =>
    switch (status) {
      ProducePlanStatus.planned => l10n.cropPlanned,
      ProducePlanStatus.planted => l10n.cropPlanted,
      ProducePlanStatus.growing => l10n.cropGrowing,
      ProducePlanStatus.harvested => l10n.cropHarvested,
      ProducePlanStatus.failed => l10n.cropFailedStatus,
      _ => status.toJson(),
    };

StatusChip cropStatusChip(AppLocalizations l10n, ProducePlanStatus status) =>
    StatusChip(
      label: cropStatusLabel(l10n, status),
      tone: switch (status) {
        ProducePlanStatus.planted ||
        ProducePlanStatus.growing => StatusTone.info,
        ProducePlanStatus.harvested => StatusTone.success,
        ProducePlanStatus.failed => StatusTone.danger,
        _ => StatusTone.neutral,
      },
    );

/// The warning on a crop whose buyers may not get what they bought, or null.
StatusChip? cropRiskChip(AppLocalizations l10n, ProducePlan plan) {
  final risk = plan.risk;
  if (risk == null) return null;
  return StatusChip(
    label: switch (risk) {
      ProducePlanRisk.failed => l10n.soldCropFailed,
      ProducePlanRisk.shortfall => l10n.harvestShort,
      _ => l10n.dealAtRisk,
    },
    tone: StatusTone.danger,
  );
}

/// "Mon, 1 Mar", or "Mon, 1 Mar to Sat, 20 Mar".
String harvestWindow(BuildContext context, ProducePlan plan) {
  final format = context.format;
  final from = format.day(parseDay(plan.harvestFrom));
  final until = plan.harvestUntil;
  if (until == null || until == plan.harvestFrom) return from;
  return AppLocalizations.of(context)
      .dateRange(start: from, end: format.day(parseDay(until)));
}
