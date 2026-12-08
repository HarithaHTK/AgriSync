import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/widgets/item_loader.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Builds [builder] with your order that has [id].
class OrderLoader extends ConsumerWidget {
  const OrderLoader({required this.id, required this.builder, super.key});

  final String id;
  final Widget Function(BuildContext context, SellerOrder order) builder;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return ItemLoader<SellerOrder>(
      title: l10n.detailOrder,
      items: ref.watch(ordersProvider),
      matches: (order) => order.id == id,
      builder: builder,
      onRetry: () => ref.invalidate(ordersProvider),
      goneMessage: l10n.orderGone,
      backLabel: l10n.backToOrders,
      listPath: '/orders',
    );
  }
}
