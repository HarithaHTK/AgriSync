import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// Where one of your offers stands.
StatusChip offerChip(AppLocalizations l10n, ProduceOffer offer) {
  final (label, tone) = switch (offer.status) {
    ProduceOfferStatus.draft => (l10n.offerNotOnMarket, StatusTone.neutral),
    ProduceOfferStatus.closed => (
      offer.available > 0 ? l10n.offerClosed : l10n.offerSoldOut,
      StatusTone.neutral,
    ),
    ProduceOfferStatus.open when offer.expired => (
      l10n.offerExpired,
      StatusTone.warning,
    ),
    ProduceOfferStatus.open => (l10n.onTheMarket, StatusTone.info),
    _ => (offer.status.toJson(), StatusTone.neutral),
  };
  return StatusChip(label: label, tone: tone);
}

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

/// Whether the crop behind a pre-harvest offer is harvested or failed, after
/// which the offer can't go back on the market.
bool offerCropOver(ProduceOffer offer) =>
    offer.plan?.status == OfferPlanStatus.harvested ||
    offer.plan?.status == OfferPlanStatus.failed;
