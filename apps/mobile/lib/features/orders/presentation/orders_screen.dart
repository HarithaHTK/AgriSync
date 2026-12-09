import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/main_app_bar.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/features/orders/presentation/widgets/order_row.dart';
import 'package:agrisync/features/orders/presentation/widgets/placed_list.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// What you have agreed to deliver and, for sellers and suppliers, what you
/// bought on the market.
class OrdersScreen extends ConsumerStatefulWidget {
  const OrdersScreen({super.key});

  @override
  ConsumerState<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends ConsumerState<OrdersScreen> {
  @override
  void initState() {
    super.initState();
    // Orders are made by other people accepting, so look again on opening.
    // After this frame: Home may be listening, and can't be rebuilt while
    // this screen is being built.
    unawaited(
      Future.microtask(() {
        if (!mounted) return;
        ref
          ..invalidate(ordersProvider)
          ..invalidate(myOfferRequestsProvider);
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    // A buyer only has orders for stock they sold.
    final buyer = ref.watch(sessionProvider).value?.role == Role.buyer;
    final toFill = AsyncList<SellerOrder>(
      value: ref.watch(ordersProvider),
      onRefresh: () => ref.refresh(ordersProvider.future),
      empty: EmptyState(
        icon: Destination.orders.icon,
        message: buyer ? l10n.ordersEmptyBuyer : l10n.ordersEmpty,
        // Orders come from the market, for sellers and suppliers.
        actionLabel: buyer ? null : l10n.openMarket,
        onAction: buyer ? null : () => context.go('/market'),
      ),
      itemBuilder: orderRow,
    );
    if (buyer) {
      return Scaffold(
        appBar: MainAppBar(title: l10n.navOrders),
        body: toFill,
      );
    }
    // The same tabs as on the web portal.
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: MainAppBar(
          title: l10n.navOrders,
          bottom: TabBar(
            tabs: [
              Tab(text: l10n.ordersToFillTab),
              Tab(text: l10n.ordersPlacedTab),
            ],
          ),
        ),
        body: TabBarView(children: [toFill, const PlacedList()]),
      ),
    );
  }
}
