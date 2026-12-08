import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/widgets.dart';

/// The day, or the days, a demand is needed.
String demandWhen(BuildContext context, Demand demand) {
  final format = context.format;
  final start = format.day(parseDay(demand.periodStart));
  if (demand.periodEnd == demand.periodStart) return start;
  return AppLocalizations.of(context)
      .dateRange(start: start, end: format.day(parseDay(demand.periodEnd)));
}
