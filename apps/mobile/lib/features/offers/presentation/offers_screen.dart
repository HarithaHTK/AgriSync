import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/offer_dates.dart';
import 'package:agrisync/features/offers/application/offers_controller.dart';
import 'package:agrisync/features/offers/presentation/widgets/offer_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Everything you've offered for sale.
class OffersScreen extends ConsumerStatefulWidget {
  const OffersScreen({super.key});

  @override
  ConsumerState<OffersScreen> createState() => _OffersScreenState();
}

class _OffersScreenState extends ConsumerState<OffersScreen> {
  @override
  void initState() {
    super.initState();
    // Others send requests, so ask again each time the screen is opened.
    // After this frame, as the other list screens do.
    unawaited(
      Future.microtask(() {
        if (mounted) ref.invalidate(myOffersProvider);
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    // Only suppliers have crops to sell from.
    final grows =
        ref.watch(sessionProvider.select((s) => s.value?.role)) ==
        Role.supplier;
    return Scaffold(
      appBar: AppBar(title: Text(l10n.navOffers)),
      body: AsyncList<ProduceOffer>(
        value: ref.watch(myOffersProvider),
        onRefresh: () => ref.refresh(myOffersProvider.future),
        empty: grows
            ? EmptyState(
                icon: Destination.offers.icon,
                message: l10n.offersEmptySupplier,
                actionLabel: l10n.openProduce,
                onAction: () => context.go('/produce'),
              )
            : EmptyState(
                icon: Destination.offers.icon,
                message: l10n.offersEmpty,
              ),
        itemBuilder: _row,
      ),
    );
  }

  Widget _row(BuildContext context, ProduceOffer offer) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final pending = offer.pendingRequests.toInt();
    return ListRow(
      title: offer.product,
      status: offerChip(l10n, offer),
      fact: l10n.quantityLeftAt(
        quantity: format.quantity(offer.available, offer.unit),
        price: format.unitPrice(offer.unitPrice, offer.unit),
      ),
      lines: [
        // Someone waiting for an answer matters more than the dates.
        if (pending > 0)
          l10n.requestsAwaitingYou(count: pending)
        else
          offerDates(context, offer),
      ],
      onTap: () => unawaited(context.push('/offers/${offer.id}')),
    );
  }
}
