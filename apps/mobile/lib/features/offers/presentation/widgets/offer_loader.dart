import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/widgets/item_loader.dart';
import 'package:agrisync/features/offers/application/offers_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Builds [builder] with your offer that has [id].
class OfferLoader extends ConsumerWidget {
  const OfferLoader({required this.id, required this.builder, super.key});

  final String id;
  final Widget Function(BuildContext context, ProduceOffer offer) builder;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return ItemLoader<ProduceOffer>(
      title: l10n.detailOffer,
      items: ref.watch(myOffersProvider),
      matches: (offer) => offer.id == id,
      builder: builder,
      onRetry: () => ref.invalidate(myOffersProvider),
      goneMessage: l10n.offerGone,
      backLabel: l10n.backToStocks,
      listPath: '/stocks?tab=market',
    );
  }
}
