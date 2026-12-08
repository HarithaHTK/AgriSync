import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/widgets.dart';

StatusChip homeAlertChip(AppLocalizations l10n, HomeAlert alert) {
  if (alert.kind == HomeAlertKind.heavyRain) {
    return StatusChip(label: l10n.heavyRain, tone: StatusTone.warning);
  }
  return switch (alert.severity) {
    HomeAlertSeverity.extreme => StatusChip(
      label: l10n.floodExtreme,
      tone: StatusTone.danger,
    ),
    HomeAlertSeverity.severe => StatusChip(
      label: l10n.floodSevere,
      tone: StatusTone.danger,
    ),
    HomeAlertSeverity.aboveNormal => StatusChip(
      label: l10n.floodAboveNormal,
      tone: StatusTone.warning,
    ),
    _ => StatusChip(label: l10n.weatherWarning, tone: StatusTone.warning),
  };
}

/// "80 mm expected, Thu, 3 Dec", or "Kelani Ganga, from Thu, 3 Dec".
String homeAlertText(BuildContext context, HomeAlert alert) {
  final l10n = AppLocalizations.of(context);
  final day = context.format.day(parseDay(alert.date));
  if (alert.rainMm case final mm?) {
    return l10n.rainExpected(
      amount: context.format.quantity(mm.round(), l10n.millimetres),
      day: day,
    );
  }
  if (alert.river case final river?) {
    return l10n.riverFrom(river: river, day: day);
  }
  return l10n.fromDay(day: day);
}
