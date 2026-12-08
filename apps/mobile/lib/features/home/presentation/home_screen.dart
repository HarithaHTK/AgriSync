import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/lot_state_chip.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/order_chips.dart';
import 'package:agrisync/core/widgets/plan_risk_chip.dart';
import 'package:agrisync/core/widgets/request_status_chip.dart';
import 'package:agrisync/features/home/application/home_todo.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/features/requests/application/request_entry.dart';
import 'package:agrisync/features/stock/application/stock_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// How many rows a section shows before it links to its whole list.
const _shown = 3;

/// A to-do list: what needs you, each row opening the thing to act on.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  Future<void> _refresh(WidgetRef ref) async {
    refreshHome(ref.invalidate);
    try {
      await Future.wait<Object?>([
        ref.read(ordersProvider.future),
        ref.read(lotsProvider.future),
      ]);
    } on Object {
      // The screen shows why.
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final todo = ref.watch(homeTodoProvider);
    final failure = todo.failure;

    final Widget body;
    if (todo.loading) {
      body = const LoadingRows();
    } else if (failure != null && todo.nothingLoaded) {
      body = ErrorState(
        message: failure.messages(l10n).join('\n'),
        onRetry: () => refreshHome(ref.invalidate),
      );
    } else {
      body = RefreshIndicator(
        onRefresh: () => _refresh(ref),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.only(bottom: Space.xl),
          children: [
            // Part of the list may be missing, so say so.
            if (failure != null)
              Padding(
                padding: const EdgeInsets.all(Space.screen),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: Space.sm,
                  children: [
                    FormErrors(messages: failure.messages(l10n)),
                    TextButton(
                      onPressed: () => refreshHome(ref.invalidate),
                      child: Text(l10n.tryAgain),
                    ),
                  ],
                ),
              )
            else if (todo.isEmpty)
              EmptyState(message: l10n.homeEmpty),
            ..._sections(context, todo),
          ],
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(title: Text(l10n.navHome)),
      body: body,
    );
  }

  List<Widget> _sections(BuildContext context, HomeTodo todo) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    void open(String path) => unawaited(context.push(path));
    String day(String value) => format.day(parseDay(value));

    ListRow order(SellerOrder order) => ListRow(
      title: order.product,
      status:
          orderRisk(l10n, order)?.chip ?? orderStatusChip(l10n, order.status),
      lines: [
        l10n.quantityFor(
          quantity: format.quantity(order.quantity, order.unit),
          name: order.buyerName,
        ),
        l10n.deliverOn(day: day(order.date)),
      ],
      onTap: () => open('/orders/${order.id}'),
    );

    List<Widget> section(
      String title,
      List<ListRow> rows, {
      String? all,
      String? path,
    }) {
      final cut = path != null && rows.length > _shown;
      if (rows.isEmpty) return const [];
      return [
        Padding(
          padding: const EdgeInsets.fromLTRB(
            Space.screen,
            Space.xl,
            Space.screen,
            Space.sm,
          ),
          child: Semantics(
            header: true,
            child: Text(title, style: AppText.heading),
          ),
        ),
        for (final (index, row)
            in (cut ? rows.take(_shown) : rows).indexed) ...[
          if (index > 0) const Divider(),
          row,
        ],
        if (cut) ...[
          const Divider(),
          ListRow(title: all!, onTap: () => open(path)),
        ],
      ];
    }

    return [
      // Orders at risk are never cut short: each needs a decision.
      ...section(l10n.homeAtRisk, todo.ordersAtRisk.map(order).toList()),
      ...section(
        l10n.homeDealsAtRisk,
        [
          for (final request in todo.dealsAtRisk)
            ListRow(
              title: request.product,
              status: planRiskChip(l10n, request.planRisk!.toJson()),
              lines: [
                l10n.quantityFrom(
                  quantity: format.quantity(request.quantity, request.unit),
                  name:
                      '${request.poster.firstName} ${request.poster.lastName}',
                ),
                l10n.deliverOn(day: day(request.date)),
              ],
              onTap: () => open('/requests/${request.id}'),
            ),
        ],
        all: l10n.allMyRequests,
        path: '/requests',
      ),
      ...section(
        l10n.homeToAnswer,
        [
          for (final request in todo.toAnswer)
            ListRow(
              title: request.product,
              status: requestStatusChip(l10n, request.status),
              lines: [
                switch (request) {
                  SupplyEntry() => l10n.theyOffer(
                    name: request.requesterName,
                    amount: format.quantity(request.quantity, request.unit),
                  ),
                  OfferEntry() => l10n.theyWant(
                    name: request.requesterName,
                    amount: format.quantity(request.quantity, request.unit),
                  ),
                },
                l10n.deliveryOn(day: day(request.date)),
              ],
              onTap: () => open('/received/${request.id}'),
            ),
        ],
        all: l10n.allRequestsReceived,
        path: '/received',
      ),
      ...section(
        l10n.homeOrdersDue,
        todo.ordersDue.map(order).toList(),
        all: l10n.allOrders,
        path: '/orders',
      ),
      ...section(
        l10n.homeStock,
        [
          for (final lot in todo.stock)
            ListRow(
              title: lot.product,
              status: lotStateChip(l10n, lot.state),
              lines: [
                l10n.quantityInLot(
                  quantity: format.quantity(lot.remaining, lot.unit),
                  code: lot.code,
                ),
                if (lot.bestBefore case final value?)
                  l10n.bestBeforeOn(day: day(value))
                else
                  l10n.stockedOn(day: day(lot.stockedAt)),
              ],
              onTap: () => open('/stocks/${lot.id}'),
            ),
        ],
        all: l10n.allStocks,
        path: '/stocks',
      ),
    ];
  }
}
