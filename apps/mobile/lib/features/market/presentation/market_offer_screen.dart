import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/detail_header.dart';
import 'package:agrisync/core/widgets/detail_row.dart';
import 'package:agrisync/core/widgets/fact_panel.dart';
import 'package:agrisync/core/widgets/offer_dates.dart';
import 'package:agrisync/core/widgets/request_status_chip.dart';
import 'package:agrisync/core/widgets/section.dart';
import 'package:agrisync/features/market/application/produce_market_controller.dart';
import 'package:agrisync/features/market/presentation/widgets/market_offer_loader.dart';
import 'package:agrisync/features/market/presentation/widgets/market_offer_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Produce someone has for sale, with the way to ask for some of it.
class MarketOfferScreen extends StatelessWidget {
  const MarketOfferScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      MarketOfferLoader(id: id, builder: (context, offer) => _Offer(offer));
}

class _Offer extends ConsumerWidget {
  const _Offer(this.offer);

  final ProduceOffer offer;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final role = ref.watch(sessionProvider).value?.role;
    final canRequest =
        role == Role.buyer || role == Role.seller || role == Role.supplier;
    final pending =
        ref.watch(pendingOfferRequestsProvider)[offer.id] ?? const [];

    return ActionScaffold(
      title: l10n.detailMarketOffer,
      actions: [
        if (canRequest)
          AppButton.primary(
            label: l10n.requestProduce,
            onPressed: () =>
                unawaited(context.push('/market/produce/${offer.id}/request')),
          ),
      ],
      children: [
        DetailHeader(
          title: offer.product,
          figure: l10n.availableAt(
            quantity: format.quantity(offer.available, offer.unit),
            price: format.unitPrice(offer.unitPrice, offer.unit),
          ),
        ),
        const SizedBox(height: Space.lg),
        FactPanel(
          children: [
            DetailRow(
              label: l10n.availableLabel,
              value: offerDates(context, offer),
            ),
            if (isBeforeHarvest(offer))
              if (offer.plan case final plan?)
                DetailRow(
                  label: l10n.harvestLabel,
                  value: l10n.notHarvestedYet(
                    day: format.day(parseDay(plan.harvestFrom)),
                  ),
                ),
            DetailRow(label: _sellerLabel(l10n), value: sellerName(offer)),
            if (offer.location case final location? when location.isNotEmpty)
              DetailRow(label: l10n.locationLabel, value: location),
            if (offer.category case final category? when category.isNotEmpty)
              DetailRow(label: l10n.categoryLabel, value: category),
          ],
        ),
        if (offer.notes case final notes? when notes.isNotEmpty)
          Section(
            title: l10n.notesLabel,
            children: [Text(notes, style: AppText.body)],
          ),
        if (pending.isNotEmpty)
          Section(
            title: l10n.yourRequests,
            children: [
              for (final request in pending)
                Padding(
                  padding: const EdgeInsets.only(bottom: Space.sm),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: Space.xs,
                    children: [
                      Text(
                        l10n.requestSummary(
                          quantity: format.quantity(
                            request.quantity,
                            request.unit,
                          ),
                          price: format.unitPrice(
                            request.unitPrice,
                            request.unit,
                          ),
                          day: format.day(parseDay(request.date)),
                        ),
                        style: AppText.body,
                      ),
                      requestStatusChip(l10n, 'PENDING'),
                    ],
                  ),
                ),
            ],
          ),
      ],
    );
  }

  String _sellerLabel(AppLocalizations l10n) => switch (offer.posterRole) {
    OfferPosterRole.buyer => l10n.accountBuyer,
    OfferPosterRole.seller => l10n.accountSeller,
    OfferPosterRole.supplier => l10n.accountSupplier,
    _ => l10n.postedByLabel,
  };
}
