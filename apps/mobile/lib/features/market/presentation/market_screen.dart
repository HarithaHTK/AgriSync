import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/main_app_bar.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/request_status_chip.dart';
import 'package:agrisync/core/widgets/search_field.dart';
import 'package:agrisync/features/market/application/market_controller.dart';
import 'package:agrisync/features/market/application/produce_market_controller.dart';
import 'package:agrisync/features/market/presentation/widgets/market_offer_text.dart';
import 'package:agrisync/features/market/presentation/widgets/need_text.dart';
import 'package:agrisync/features/market/presentation/widgets/product_insight_row.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Every product's balance, what others need supplied, and what they have for
/// sale: the same tabs as the web portal's Market.
class MarketScreen extends ConsumerStatefulWidget {
  const MarketScreen({this.product, super.key});

  /// What to search for from the start.
  final String? product;

  @override
  ConsumerState<MarketScreen> createState() => _MarketScreenState();
}

class _MarketScreenState extends ConsumerState<MarketScreen>
    with SingleTickerProviderStateMixin {
  /// Opens on Products, as the web portal does, or on Demands & orders for a
  /// need from Home.
  late final _tabs = TabController(
    length: 4,
    vsync: this,
    initialIndex: widget.product == null ? _products : _demands,
  );

  static const _products = 0;
  static const _demands = 1;
  static const _stocks = 2;
  static const _produced = 3;

  /// Searches every tab.
  late final _search = TextEditingController(text: widget.product);

  @override
  void initState() {
    super.initState();
    _search.addListener(() => setState(() {}));
  }

  @override
  void didUpdateWidget(MarketScreen old) {
    super.didUpdateWidget(old);
    // Opened again for a need, from Home.
    final product = widget.product;
    if (product != null && product != old.product) {
      _search.text = product;
      _tabs.index = _demands;
    }
  }

  @override
  void dispose() {
    _tabs.dispose();
    _search.dispose();
    super.dispose();
  }

  Future<Object?> _refreshOffers() {
    ref.invalidate(myOfferRequestsProvider);
    return ref.refresh(marketOffersProvider.future);
  }

  /// Shows where a product's demand or supply is: what's wanted first, then
  /// stock, then produce.
  void _open(MarketProductInsight product) {
    _search.text = product.product;
    final stock = product.forSaleBy.buyers + product.forSaleBy.sellers;
    _tabs.animateTo(switch (product) {
      _ when product.needed > 0 => _demands,
      _ when stock > 0 => _stocks,
      _ when product.forSaleBy.producers > 0 || product.coming > 0 => _produced,
      _ => _demands,
    });
  }

  Future<Object?> _refresh() {
    ref.invalidate(mySupplyRequestsProvider);
    return ref.refresh(needsProvider.future);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final typed = _search.text.trim();
    final query = typed.toLowerCase();
    return Scaffold(
      appBar: MainAppBar(
        title: l10n.navMarket,
        bottom: TabBar(
          controller: _tabs,
          isScrollable: true,
          tabAlignment: TabAlignment.start,
          tabs: [
            Tab(text: l10n.marketProductsTab),
            Tab(text: l10n.marketDemandsTab),
            Tab(text: l10n.marketStocksTab),
            Tab(text: l10n.marketProducedTab),
          ],
        ),
      ),
      body: TabBarView(
        controller: _tabs,
        children: [
          // Each loads when it's first looked at.
          Consumer(
            builder: (context, ref, _) => AsyncList<MarketProductInsight>(
              value: ref.watch(productInsightsProvider),
              onRefresh: () => ref.refresh(productInsightsProvider.future),
              empty: EmptyState(
                icon: Destination.market.icon,
                message: l10n.productsEmpty,
              ),
              header: _searchField(context),
              where: (product) =>
                  product.product.toLowerCase().contains(query) ||
                  (product.category?.toLowerCase().contains(query) ?? false),
              noMatch: l10n.productsNoMatch(query: typed),
              itemBuilder: (context, product) => ProductInsightRow(
                product: product,
                onTap: () => _open(product),
              ),
            ),
          ),
          Consumer(
            builder: (context, ref, _) {
              final pending = ref.watch(pendingRequestsProvider);
              return AsyncList<FeedPost>(
                value: ref.watch(needsProvider),
                onRefresh: _refresh,
                empty: EmptyState(
                  icon: Destination.market.icon,
                  message: l10n.marketEmpty,
                ),
                header: _searchField(context),
                where: (post) => post.product.toLowerCase().contains(query),
                noMatch: l10n.marketNoMatch(query: typed),
                itemBuilder: (context, post) =>
                    _row(context, post, pending[post.id]),
              );
            },
          ),
          _offers(
            context,
            from: const [OfferPosterRole.buyer, OfferPosterRole.seller],
            empty: l10n.stockMarketEmpty,
            noMatch: l10n.stockMarketNoMatch(query: typed),
            query: query,
          ),
          _offers(
            context,
            from: const [OfferPosterRole.supplier],
            empty: l10n.produceMarketEmpty,
            noMatch: l10n.produceMarketNoMatch(query: typed),
            query: query,
          ),
        ],
      ),
    );
  }

  /// Offers on the market from these roles: Stocks from buyers and sellers,
  /// Produced from suppliers, as on the web portal.
  Widget _offers(
    BuildContext context, {
    required List<OfferPosterRole> from,
    required String empty,
    required String noMatch,
    required String query,
  }) => Consumer(
    builder: (context, ref, _) {
      final pending = ref.watch(pendingOfferRequestsProvider);
      return AsyncList<ProduceOffer>(
        value: ref
            .watch(marketOffersProvider)
            .whenData(
              (offers) => [
                ...offers.where((offer) => from.contains(offer.posterRole)),
              ],
            ),
        onRefresh: _refreshOffers,
        empty: EmptyState(icon: Destination.market.icon, message: empty),
        header: _searchField(context),
        where: (offer) => offer.product.toLowerCase().contains(query),
        noMatch: noMatch,
        itemBuilder: (context, offer) =>
            _offerRow(context, offer, pending.containsKey(offer.id)),
      );
    },
  );

  Widget _searchField(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        Space.screen,
        Space.md,
        Space.screen,
        Space.sm,
      ),
      child: SearchField(
        controller: _search,
        hint: l10n.searchByProduct,
        leading: const Icon(Icons.search),
        trailing: _search.text.isEmpty
            ? null
            : IconButton(
                tooltip: l10n.clearSearch,
                onPressed: _search.clear,
                icon: const Icon(Icons.close),
              ),
      ),
    );
  }

  Widget _row(
    BuildContext context,
    FeedPost post,
    List<SupplyRequest>? pending,
  ) {
    final l10n = AppLocalizations.of(context);
    return ListRow(
      title: post.product,
      status: pending == null ? null : requestStatusChip(l10n, 'PENDING'),
      fact: l10n.stillNeeded(
        quantity: context.format.quantity(post.remaining, post.unit),
      ),
      lines: [
        l10n.posterNeedsBy(
          name: posterName(post),
          when: neededWhen(context, post),
        ),
      ],
      onTap: () => unawaited(context.push('/market/${post.id}')),
    );
  }

  Widget _offerRow(BuildContext context, ProduceOffer offer, bool pending) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    return ListRow(
      title: offer.product,
      status: pending ? requestStatusChip(l10n, 'PENDING') : null,
      fact: l10n.availableAt(
        quantity: format.quantity(offer.available, offer.unit),
        price: format.unitPrice(offer.unitPrice, offer.unit),
      ),
      lines: [sellerAndWhen(context, offer)],
      onTap: () => unawaited(context.push('/market/produce/${offer.id}')),
    );
  }
}
