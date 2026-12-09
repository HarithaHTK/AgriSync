import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/main_app_bar.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/search_field.dart';
import 'package:agrisync/features/offers/presentation/widgets/my_offers_list.dart';
import 'package:agrisync/features/stock/application/stock_controller.dart';
import 'package:agrisync/features/stock/presentation/widgets/delivery_list.dart';
import 'package:agrisync/features/stock/presentation/widgets/incoming_list.dart';
import 'package:agrisync/features/stock/presentation/widgets/lot_row.dart';
import 'package:agrisync/features/stock/presentation/widgets/stock_tab_lists.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// The tabs of My stocks, named as on the web portal.
enum StockTab {
  allocate,
  released,
  inStock,
  extra,
  incoming,
  outgoing,
  delivered,
  waste,
  market;

  String label(AppLocalizations l10n) => switch (this) {
    allocate => l10n.stocksAllocateTab,
    // Stock released to needs for a buyer, orders delivered for a seller.
    released || delivered => l10n.stocksReleasedTab,
    inStock => l10n.stocksInStockTab,
    extra => l10n.stocksExtraTab,
    incoming => l10n.stocksIncomingTab,
    outgoing => l10n.stocksOutgoingTab,
    waste => l10n.stocksWasteTab,
    market => l10n.stocksOnMarketTab,
  };

  /// The tabs one role has, left to right, as on the web portal.
  static List<StockTab> of(Role? role) => switch (role) {
    Role.buyer => const [
      allocate,
      released,
      inStock,
      extra,
      incoming,
      waste,
      market,
    ],
    Role.seller || Role.supplier => const [
      inStock,
      incoming,
      outgoing,
      delivered,
      waste,
      market,
    ],
    _ => const [inStock],
  };
}

/// Your stock, lot by lot, with a way to find one by its code; what is on
/// its way in and out; and what you've put on the market.
class StocksScreen extends ConsumerStatefulWidget {
  const StocksScreen({this.tab, super.key});

  /// The tab to open on, by its name in [StockTab]. In stock if null.
  final String? tab;

  @override
  ConsumerState<StocksScreen> createState() => _StocksScreenState();
}

class _StocksScreenState extends ConsumerState<StocksScreen> {
  final _code = TextEditingController();

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _find() async {
    final code = _code.text.trim();
    if (code.isEmpty) return;
    FocusScope.of(context).unfocus();
    final router = GoRouter.of(context);
    final id = await ref.read(findLotControllerProvider.notifier).find(code);
    if (id == null || !mounted) return;
    _code.clear();
    unawaited(router.push('/stocks/$id'));
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final role = ref.watch(sessionProvider).value?.role;
    final tabs = StockTab.of(role);
    if (tabs.length == 1) {
      return Scaffold(
        appBar: MainAppBar(title: l10n.navStocks),
        body: _lots(context),
      );
    }
    final wanted = StockTab.values.asNameMap()[widget.tab];
    return DefaultTabController(
      // Opened again on another tab, from an offer that's gone.
      key: ValueKey(wanted),
      length: tabs.length,
      initialIndex: tabs.indexOf(
        wanted != null && tabs.contains(wanted) ? wanted : StockTab.inStock,
      ),
      child: Scaffold(
        appBar: MainAppBar(
          title: l10n.navStocks,
          bottom: TabBar(
            isScrollable: true,
            tabAlignment: TabAlignment.start,
            tabs: [for (final tab in tabs) Tab(text: tab.label(l10n))],
          ),
        ),
        body: TabBarView(
          children: [
            for (final tab in tabs)
              switch (tab) {
                StockTab.allocate => const AllocateInPortal(),
                StockTab.released => const ReleasedList(),
                StockTab.inStock => _lots(context),
                StockTab.extra => const ExtraList(),
                StockTab.incoming =>
                  role == Role.buyer
                      ? const DeliveryList()
                      : const IncomingList(),
                StockTab.outgoing => const OutgoingList(delivered: false),
                StockTab.delivered => const OutgoingList(delivered: true),
                StockTab.waste => const WasteList(),
                StockTab.market => const MyOffersList(),
              },
          ],
        ),
      ),
    );
  }

  Widget _lots(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Consumer(
      builder: (context, ref, _) {
        final find = ref.watch(findLotControllerProvider);
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Above the list, so a used up lot can be found with no stock left.
            Padding(
              padding: const EdgeInsets.fromLTRB(
                Space.screen,
                Space.md,
                Space.screen,
                Space.sm,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: Space.sm,
                children: [
                  SearchField(
                    controller: _code,
                    hint: l10n.findLotHint,
                    textCapitalization: TextCapitalization.characters,
                    autocorrect: false,
                    onSubmitted: (_) => unawaited(_find()),
                    trailing: IconButton(
                      tooltip: l10n.findLot,
                      onPressed: find.busy ? null : () => unawaited(_find()),
                      icon: const Icon(Icons.search),
                    ),
                  ),
                  if (find.failure case final failure?)
                    FormErrors(
                      messages: failure.kind == FailureKind.notFound
                          ? [l10n.lotCodeUnknown]
                          : failure.messages(l10n),
                    ),
                ],
              ),
            ),
            Expanded(
              child: AsyncList<StockLot>(
                value: ref.watch(lotsProvider),
                onRefresh: () => ref.refresh(lotsProvider.future),
                empty: EmptyState(
                  icon: Destination.stocks.icon,
                  message: l10n.stocksEmpty,
                ),
                itemBuilder: lotRow,
              ),
            ),
          ],
        );
      },
    );
  }
}
