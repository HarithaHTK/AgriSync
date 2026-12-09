import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/features/orders/presentation/widgets/order_row.dart';
import 'package:agrisync/features/stock/application/stock_controller.dart';
import 'package:agrisync/features/stock/presentation/widgets/lot_row.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

// The tabs of My stocks that only list, as on the web portal. Acting on them
// is still done there.

/// A buyer's Allocate tab, until the app has it (M28).
class AllocateInPortal extends StatelessWidget {
  const AllocateInPortal({super.key});

  @override
  Widget build(BuildContext context) => EmptyState(
    icon: Destination.stocks.icon,
    message: AppLocalizations.of(context).allocateInPortal,
  );
}

/// A buyer's stock released to their needs, newest first.
class ReleasedList extends ConsumerWidget {
  const ReleasedList({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return AsyncList<StockAllocation>(
      value: ref.watch(allocationsProvider),
      onRefresh: () => ref.refresh(allocationsProvider.future),
      empty: EmptyState(
        icon: Destination.stocks.icon,
        message: l10n.releasedEmpty,
      ),
      itemBuilder: (context, release) {
        final format = context.format;
        return ListRow(
          title: release.product,
          status: release.cancelledAt == null
              ? null
              : StatusChip(
                  label: l10n.requestCancelled,
                  tone: StatusTone.danger,
                ),
          fact: l10n.releasedFact(
            quantity: format.quantity(release.covered, release.unit),
          ),
          lines: [
            l10n.releaseNeededOn(
              code: release.code,
              day: format.day(parseDay(release.neededOn)),
            ),
          ],
        );
      },
    );
  }
}

/// A buyer's lots marked extra, and those past their best-before.
class ExtraList extends ConsumerWidget {
  const ExtraList({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return AsyncList<StockLot>(
      value: ref
          .watch(lotsProvider)
          .whenData(
            (lots) => [
              ...lots.where(
                (lot) =>
                    lot.state == StockLotState.extra ||
                    lot.state == StockLotState.expired,
              ),
            ],
          ),
      onRefresh: () => ref.refresh(lotsProvider.future),
      empty: EmptyState(
        icon: Destination.stocks.icon,
        message: l10n.extraEmpty,
      ),
      itemBuilder: lotRow,
    );
  }
}

/// What was wasted, newest first.
class WasteList extends ConsumerWidget {
  const WasteList({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return AsyncList<WasteRecord>(
      value: ref.watch(wasteProvider),
      onRefresh: () => ref.refresh(wasteProvider.future),
      empty: EmptyState(
        icon: Destination.stocks.icon,
        message: l10n.wasteEmpty,
      ),
      itemBuilder: (context, record) {
        final format = context.format;
        final lotId = record.lotId;
        return ListRow(
          title: record.product,
          fact: l10n.quantityInLot(
            quantity: format.quantity(record.quantity, record.unit),
            code: record.lotCode,
          ),
          lines: [
            l10n.wastedOn(day: format.day(record.wastedAt.toLocal())),
            ?record.reason,
          ],
          onTap: lotId == null
              ? null
              : () => unawaited(context.push('/stocks/$lotId')),
        );
      },
    );
  }
}

/// A seller's or supplier's orders: Outgoing for those still to deliver,
/// Released for those delivered, as on the web portal.
class OutgoingList extends ConsumerWidget {
  const OutgoingList({required this.delivered, super.key});

  final bool delivered;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    bool shown(SellerOrder order) => delivered
        ? order.status == SellerOrderStatus.delivered
        : order.status == SellerOrderStatus.inProgress ||
              order.status == SellerOrderStatus.ready;
    return AsyncList<SellerOrder>(
      value: ref
          .watch(ordersProvider)
          .whenData((orders) => [...orders.where(shown)]),
      onRefresh: () => ref.refresh(ordersProvider.future),
      empty: EmptyState(
        icon: Destination.stocks.icon,
        message: delivered ? l10n.deliveredEmpty : l10n.outgoingEmpty,
      ),
      itemBuilder: orderRow,
    );
  }
}
