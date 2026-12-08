import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/order_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/main_app_bar.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/order_chips.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// What you have agreed to deliver.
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
        ref.invalidate(ordersProvider);
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    // A buyer only has orders for stock they sold.
    final buyer = ref.watch(sessionProvider).value?.role == Role.buyer;
    return Scaffold(
      appBar: MainAppBar(title: l10n.navOrders),
      body: AsyncList<SellerOrder>(
        value: ref.watch(ordersProvider),
        onRefresh: () => ref.refresh(ordersProvider.future),
        empty: EmptyState(
          icon: Destination.orders.icon,
          message: buyer ? l10n.ordersEmptyBuyer : l10n.ordersEmpty,
          // Orders come from the market, for sellers and suppliers.
          actionLabel: buyer ? null : l10n.openMarket,
          onAction: buyer ? null : () => context.go('/market'),
        ),
        itemBuilder: _row,
      ),
    );
  }

  Widget _row(BuildContext context, SellerOrder order) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final day = format.day(parseDay(order.date));
    final open = isOpenOrder(order);
    return ListRow(
      title: order.product,
      status:
          orderRisk(l10n, order)?.chip ?? orderStatusChip(l10n, order.status),
      fact: l10n.quantityFor(
        quantity: format.quantity(order.quantity, order.unit),
        name: order.buyerName,
      ),
      lines: [
        if (order.deliveredAt case final delivered?)
          l10n.deliveredOn(day: format.day(delivered.toLocal()))
        else if (open && order.unassigned > 0)
          l10n.deliverOnShort(
            day: day,
            quantity: format.quantity(order.unassigned, order.unit),
          )
        else
          l10n.deliverOn(day: day),
      ],
      onTap: () => unawaited(context.push('/orders/${order.id}')),
    );
  }
}
