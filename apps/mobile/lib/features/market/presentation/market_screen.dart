import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/request_status_chip.dart';
import 'package:agrisync/features/market/application/market_controller.dart';
import 'package:agrisync/features/market/application/produce_market_controller.dart';
import 'package:agrisync/features/market/presentation/widgets/market_offer_text.dart';
import 'package:agrisync/features/market/presentation/widgets/need_text.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// What others need supplied, and what they have for sale.
class MarketScreen extends ConsumerStatefulWidget {
  const MarketScreen({this.product, super.key});

  /// What to search for from the start.
  final String? product;

  @override
  ConsumerState<MarketScreen> createState() => _MarketScreenState();
}

class _MarketScreenState extends ConsumerState<MarketScreen>
    with SingleTickerProviderStateMixin {
  late final _tabs = TabController(length: 2, vsync: this);

  /// Searches both lists.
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
      _tabs.index = 0;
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
      appBar: AppBar(
        title: Text(l10n.navMarket),
        bottom: TabBar(
          controller: _tabs,
          tabs: [
            Tab(text: l10n.marketNeedsTab),
            Tab(text: l10n.marketProduceTab),
          ],
        ),
      ),
      body: TabBarView(
        controller: _tabs,
        children: [
          Consumer(
            builder: (context, ref, _) {
              final pending = ref.watch(pendingRequestsProvider);
              return AsyncList<FeedPost>(
                value: ref.watch(needsProvider),
                onRefresh: _refresh,
                empty: EmptyState(message: l10n.marketEmpty),
                header: _searchField(context),
                where: (post) => post.product.toLowerCase().contains(query),
                noMatch: l10n.marketNoMatch(query: typed),
                itemBuilder: (context, post) =>
                    _row(context, post, pending[post.id]),
              );
            },
          ),
          // Loads when it's first looked at.
          Consumer(
            builder: (context, ref, _) {
              final pending = ref.watch(pendingOfferRequestsProvider);
              return AsyncList<ProduceOffer>(
                value: ref.watch(marketOffersProvider),
                onRefresh: _refreshOffers,
                empty: EmptyState(message: l10n.produceMarketEmpty),
                header: _searchField(context),
                where: (offer) => offer.product.toLowerCase().contains(query),
                noMatch: l10n.produceMarketNoMatch(query: typed),
                itemBuilder: (context, offer) =>
                    _offerRow(context, offer, pending.containsKey(offer.id)),
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _searchField(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: context.colors.border)),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: Space.screen,
          vertical: Space.sm,
        ),
        child: TextField(
          controller: _search,
          textInputAction: TextInputAction.search,
          decoration: InputDecoration(
            hintText: l10n.searchByProduct,
            prefixIcon: const Icon(Icons.search),
            suffixIcon: _search.text.isEmpty
                ? null
                : IconButton(
                    tooltip: l10n.clearSearch,
                    onPressed: _search.clear,
                    icon: const Icon(Icons.close),
                  ),
          ),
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
      lines: [
        l10n.stillNeeded(
          quantity: context.format.quantity(post.remaining, post.unit),
        ),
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
      lines: [
        l10n.availableAt(
          quantity: format.quantity(offer.available, offer.unit),
          price: format.unitPrice(offer.unitPrice, offer.unit),
        ),
        sellerAndWhen(context, offer),
      ],
      onTap: () => unawaited(context.push('/market/produce/${offer.id}')),
    );
  }
}
