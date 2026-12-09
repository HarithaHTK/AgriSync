import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/crop_text.dart';
import 'package:agrisync/core/widgets/fade_in.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/initials_avatar.dart';
import 'package:agrisync/core/widgets/list_heading.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/lot_state_chip.dart';
import 'package:agrisync/core/widgets/main_app_bar.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/notification_bell.dart';
import 'package:agrisync/core/widgets/order_chips.dart';
import 'package:agrisync/core/widgets/plan_risk_chip.dart';
import 'package:agrisync/core/widgets/request_status_chip.dart';
import 'package:agrisync/core/widgets/row_group.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/features/assistant/application/assistant_controller.dart';
import 'package:agrisync/features/assistant/application/brief_controller.dart';
import 'package:agrisync/features/home/application/home_controller.dart';
import 'package:agrisync/features/home/presentation/widgets/home_alert_text.dart';
import 'package:agrisync/features/insights/presentation/home_charts.dart';
import 'package:agrisync/features/market/application/market_controller.dart';
import 'package:agrisync/features/notifications/application/notifications_controller.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/features/produce_plans/application/produce_plans_controller.dart';
import 'package:agrisync/features/requests/application/received_controller.dart';
import 'package:agrisync/features/requests/application/request_entry.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:agrisync/features/stock/application/stock_controller.dart';
import 'package:agrisync/features/weather/presentation/weather_button.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// A to-do list: what needs you, each row opening the thing to act on. Below
/// it, the web portal home page's charts; above, the weather.
class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    // The app may have been left open since yesterday.
    _lifecycle = AppLifecycleListener(onRestart: _refresh);
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  void _refresh() =>
      refreshHome(ProviderScope.containerOf(context, listen: false));

  /// What they read or did there changes the count.
  void _openNotifications() {
    final container = ProviderScope.containerOf(context, listen: false);
    unawaited(
      context
          .push('/home/notifications')
          .whenComplete(() => container.invalidate(unreadCountProvider)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final home = ref.watch(homeProvider);
    final summary = home.value;
    final canAsk = ref.watch(assistantStatusProvider).value?.enabled ?? false;
    final error = home.isLoading ? null : home.error;
    final reasons = error == null
        ? const <String>[]
        : AppFailure.from(error).messages(l10n);

    final Widget body;
    if (summary == null) {
      body = error == null
          ? const LoadingRows()
          : ErrorState(message: reasons.join('\n'), onRetry: _refresh);
    } else {
      body = FadeIn(
        child: RefreshIndicator(
          onRefresh: () {
            _refresh();
            return ref.read(homeProvider.future).then((_) {}, onError: (_) {});
          },
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            // The last row can be scrolled clear of the button.
            padding: const EdgeInsets.only(bottom: Sizes.button + Space.xxl),
            children: [
              ..._brief(context),
              // What is shown may be out of date, so say so.
              if (error != null)
                Padding(
                  padding: const EdgeInsets.all(Space.screen),
                  child: FormErrors(messages: reasons),
                )
              else if (summary.isEmpty)
                EmptyState(icon: Icons.task_alt, message: l10n.homeEmpty),
              ..._sections(context, summary),
              // What needs doing comes first; the figures after (M43).
              const HomeCharts(),
            ],
          ),
        ),
      );
    }

    return Scaffold(
      appBar: MainAppBar(
        title: l10n.navHome,
        actions: [
          const WeatherButton(),
          NotificationBell(
            unread: ref.watch(unreadCountProvider).value ?? 0,
            onPressed: _openNotifications,
          ),
          if (ref.watch(sessionProvider).value case final user?)
            Padding(
              padding: const EdgeInsets.only(right: Space.sm),
              child: IconButton(
                tooltip: l10n.navProfile,
                onPressed: () => unawaited(context.push('/profile')),
                icon: InitialsAvatar(
                  firstName: user.firstName,
                  lastName: user.lastName,
                ),
              ),
            ),
        ],
      ),
      floatingActionButton: canAsk
          ? FloatingActionButton.extended(
              onPressed: () => unawaited(context.push('/assistant')),
              icon: const Icon(Icons.chat_outlined),
              label: Text(l10n.askAssistant),
            )
          : null,
      body: body,
    );
  }

  /// Nothing when there is no AI, or it couldn't write one.
  List<Widget> _brief(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final BriefState(:brief, :writing) = ref.watch(briefControllerProvider);
    if (brief == null && !writing) return const [];
    return [
      ListHeading(l10n.briefTitle),
      RowGroup(
        children: [
          ListRow(
            title: brief?.headline ?? l10n.briefWriting,
            working: brief == null,
            lines: [
              if (brief != null)
                l10n.briefWrittenAt(
                  time: context.format.timestamp(brief.generatedAt),
                ),
            ],
            onTap: () => unawaited(context.push('/brief')),
          ),
        ],
      ),
    ];
  }

  List<Widget> _sections(BuildContext context, HomeSummary home) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;

    // The thing may be newer than the list on the phone that its screen reads,
    // and may be dealt with by the time we come back.
    Future<void> open(String path, [List<ProviderOrFamily> lists = const []]) {
      final container = ProviderScope.containerOf(context, listen: false);
      lists.forEach(container.invalidate);
      return context
          .push(path)
          .whenComplete(() => container.invalidate(homeProvider));
    }

    String day(String value) => format.day(parseDay(value));

    ListRow order(SellerOrder order) => ListRow(
      title: order.product,
      status:
          orderRisk(l10n, order)?.chip ?? orderStatusChip(l10n, order.status),
      fact: l10n.quantityFor(
        quantity: format.quantity(order.quantity, order.unit),
        name: order.buyerName,
      ),
      lines: [l10n.deliverOn(day: day(order.date))],
      onTap: () => open('/orders/${order.id}', [ordersProvider]),
    );

    List<Widget> section(
      String title,
      List<ListRow> rows, {
      num total = 0,
      String? all,
      String? path,
    }) {
      if (rows.isEmpty) return const [];
      return [
        ListHeading(title),
        RowGroup(
          children: [
            ...rows,
            if (path != null && total > rows.length)
              ListRow(title: all!, onTap: () => open(path)),
          ],
        ),
      ];
    }

    return [
      ...section(l10n.homeAlerts, [
        for (final alert in home.alerts.items)
          ListRow(
            title: alert.place,
            status: homeAlertChip(l10n, alert),
            lines: [homeAlertText(context, alert)],
          ),
      ]),
      // The server never cuts these short: each needs a decision.
      ...section(l10n.homeAtRisk, home.ordersAtRisk.items.map(order).toList()),
      ...section(
        l10n.homeDealsAtRisk,
        [
          for (final request in home.dealsAtRisk.items)
            ListRow(
              title: request.product,
              status: planRiskChip(l10n, request.planRisk!.toJson()),
              fact: l10n.quantityFrom(
                quantity: format.quantity(request.quantity, request.unit),
                name: '${request.poster.firstName} ${request.poster.lastName}',
              ),
              lines: [l10n.deliverOn(day: day(request.date))],
              onTap: () =>
                  open('/requests/${request.id}', [myOfferRequestsProvider]),
            ),
        ],
        total: home.dealsAtRisk.total,
        all: l10n.allMyRequests,
        path: '/requests',
      ),
      ...section(
        l10n.homeToAnswer,
        [
          for (final request
              in home.requestsToAnswer.items.map(_entry).nonNulls)
            ListRow(
              title: request.product,
              status: requestStatusChip(l10n, request.status),
              fact: switch (request) {
                SupplyEntry() => l10n.theyOffer(
                  name: request.requesterName,
                  amount: format.quantity(request.quantity, request.unit),
                ),
                OfferEntry() => l10n.theyWant(
                  name: request.requesterName,
                  amount: format.quantity(request.quantity, request.unit),
                ),
              },
              lines: [l10n.deliveryOn(day: day(request.date))],
              onTap: () => open('/received/${request.id}', [
                receivedSupplyRequestsProvider,
                receivedOfferRequestsProvider,
              ]),
            ),
        ],
        total: home.requestsToAnswer.total,
        all: l10n.allRequestsReceived,
        path: '/received',
      ),
      ...section(
        l10n.homeOrdersDue,
        home.ordersDue.items.map(order).toList(),
        total: home.ordersDue.total,
        all: l10n.allOrders,
        path: '/orders',
      ),
      ...section(
        l10n.homeHarvests,
        [
          for (final HomeHarvest(:plan, :overdue) in home.harvests.items)
            ListRow(
              title: plan.product,
              status: overdue
                  ? StatusChip(label: l10n.overdue, tone: StatusTone.warning)
                  : cropStatusChip(l10n, plan.status),
              fact: l10n.quantityExpected(
                quantity: format.quantity(plan.expectedQuantity, plan.unit),
              ),
              lines: [l10n.harvestOn(when: harvestWindow(context, plan))],
              onTap: () => open('/produce/${plan.id}', [producePlansProvider]),
            ),
        ],
        total: home.harvests.total,
        all: l10n.allCrops,
        path: '/produce',
      ),
      ...section(
        l10n.homeStock,
        [
          for (final lot in home.lotsToCheck.items)
            ListRow(
              title: lot.product,
              status: lotStateChip(l10n, lot.state),
              fact: l10n.quantityInLot(
                quantity: format.quantity(lot.remaining, lot.unit),
                code: lot.code,
              ),
              lines: [
                if (lot.bestBefore case final value?)
                  l10n.bestBeforeOn(day: day(value))
                else
                  l10n.stockedOn(day: day(lot.stockedAt)),
              ],
              onTap: () => open('/stocks/${lot.id}', [lotsProvider]),
            ),
        ],
        total: home.lotsToCheck.total,
        all: l10n.allStocks,
        path: '/stocks',
      ),
      ...section(
        l10n.homeNeeds,
        [
          for (final need in home.needs.items)
            ListRow(
              title: need.product,
              fact: l10n.stillNeeded(
                quantity: format.quantity(need.needed, need.unit),
              ),
              lines: [
                if (need.neededBy case final value?)
                  l10n.neededBy(day: day(value)),
              ],
              onTap: () => open(
                Uri(
                  path: '/market',
                  queryParameters: {'product': need.product},
                ).toString(),
                [needsProvider],
              ),
            ),
        ],
        total: home.needs.total,
        all: l10n.allNeeds,
        path: '/market',
      ),
    ];
  }
}

/// Null for a kind of request this version of the app doesn't know.
RequestEntry? _entry(HomeRequest request) => switch (request) {
  HomeRequest(:final supplyRequest?) => SupplyEntry(supplyRequest),
  HomeRequest(:final offerRequest?) => OfferEntry(offerRequest),
  _ => null,
};
