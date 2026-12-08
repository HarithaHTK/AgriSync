import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/widgets.dart';

/// "Nimal Perera".
String sellerName(ProduceOffer offer) =>
    '${offer.postedBy.firstName} ${offer.postedBy.lastName}';

/// Whether it's a crop that is still to be harvested.
bool isBeforeHarvest(ProduceOffer offer) =>
    offer.plan?.status == OfferPlanStatus.planned ||
    offer.plan?.status == OfferPlanStatus.planted ||
    offer.plan?.status == OfferPlanStatus.growing;

/// Who has it, and when: now, from a later day, or once it's harvested.
String sellerAndWhen(BuildContext context, ProduceOffer offer) {
  final l10n = AppLocalizations.of(context);
  final name = sellerName(offer);
  final day = context.format.day(parseDay(offer.availableFrom));
  if (isBeforeHarvest(offer)) {
    return l10n.sellerHarvestFrom(name: name, day: day);
  }
  return offer.upcoming
      ? l10n.sellerFromDay(name: name, day: day)
      : l10n.sellerAvailableNow(name: name);
}
