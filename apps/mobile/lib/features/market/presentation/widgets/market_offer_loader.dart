import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/widgets/item_loader.dart';
import 'package:agrisync/features/market/application/produce_market_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Builds [builder] with the offer on the market that has [id].
class MarketOfferLoader extends ConsumerWidget {
  const MarketOfferLoader({required this.id, required this.builder, super.key});

  final String id;
  final Widget Function(BuildContext context, ProduceOffer offer) builder;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return ItemLoader<ProduceOffer>(
      title: l10n.detailMarketOffer,
      items: ref.watch(marketOffersProvider),
      matches: (offer) => offer.id == id,
      builder: builder,
      onRetry: () => ref.invalidate(marketOffersProvider),
      goneMessage: l10n.needGone,
      backLabel: l10n.backToMarket,
      listPath: '/market',
    );
  }
}
