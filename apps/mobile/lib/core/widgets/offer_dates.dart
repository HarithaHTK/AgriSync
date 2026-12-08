import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/widgets.dart';

/// "From Mon, 4 Mar", or "Mon, 4 Mar to Fri, 8 Mar".
String offerDates(BuildContext context, ProduceOffer offer) {
  final l10n = AppLocalizations.of(context);
  final format = context.format;
  final from = format.day(parseDay(offer.availableFrom));
  return switch (offer.availableUntil) {
    final until? => l10n.dateRange(
      start: from,
      end: format.day(parseDay(until)),
    ),
    null => l10n.fromDay(day: from),
  };
}
