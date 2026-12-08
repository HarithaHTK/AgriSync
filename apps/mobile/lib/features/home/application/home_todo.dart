import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/order_state.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/features/requests/application/received_controller.dart';
import 'package:agrisync/features/requests/application/request_entry.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:agrisync/features/stock/application/stock_controller.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';

/// What is waiting for you, from the lists the other screens use.
class HomeTodo {
  const HomeTodo({
    this.ordersAtRisk = const [],
    this.dealsAtRisk = const [],
    this.toAnswer = const [],
    this.ordersDue = const [],
    this.stock = const [],
    this.loading = false,
    this.failure,
    this.nothingLoaded = false,
  });

  /// Open orders in trouble.
  final List<SellerOrder> ordersAtRisk;

  /// What you asked to buy from a crop that failed or came in short.
  final List<OfferRequest> dealsAtRisk;

  /// Requests waiting for your answer.
  final List<RequestEntry> toAnswer;

  /// The other open orders, the next delivery first.
  final List<SellerOrder> ordersDue;

  /// Lots to check, use soon or discard.
  final List<StockLot> stock;

  /// A list is still on its first load.
  final bool loading;

  /// Why a list couldn't be loaded, or null.
  final AppFailure? failure;

  /// Every list failed.
  final bool nothingLoaded;

  bool get isEmpty =>
      ordersAtRisk.isEmpty &&
      dealsAtRisk.isEmpty &&
      toAnswer.isEmpty &&
      ordersDue.isEmpty &&
      stock.isEmpty;
}

/// Whether an open order has something wrong with it.
bool _atRisk(SellerOrder order) => isUnwanted(order) || order.planRisk != null;

const List<StockLotState> _toLookAt = [
  StockLotState.awaitingInspection,
  StockLotState.expiring,
  StockLotState.expired,
];

final homeTodoProvider = Provider.autoDispose<HomeTodo>((ref) {
  final orders = ref.watch(ordersProvider);
  final requests = ref.watch(receivedRequestsProvider);
  final sent = ref.watch(myOfferRequestsProvider);
  final lots = ref.watch(lotsProvider);
  final all = <AsyncValue<Object?>>[orders, requests, sent, lots];

  if (all.any((list) => list.isLoading && !list.hasValue && !list.hasError)) {
    return const HomeTodo(loading: true);
  }
  final error = all
      .where((list) => !list.isLoading && list.hasError)
      .map((list) => list.error)
      .firstOrNull;
  final open = (orders.value ?? []).where(isOpenOrder);

  return HomeTodo(
    ordersAtRisk: open.where(_atRisk).toList(),
    dealsAtRisk: [
      for (final request in sent.value ?? <OfferRequest>[])
        if (request.planRisk != null) request,
    ],
    toAnswer: [
      for (final request in requests.value ?? <RequestEntry>[])
        if (request.isPending) request,
    ],
    ordersDue: open.where((order) => !_atRisk(order)).toList(),
    stock: [
      for (final lot in lots.value ?? <StockLot>[])
        if (_toLookAt.contains(lot.state)) lot,
    ],
    failure: error == null ? null : AppFailure.from(error),
    nothingLoaded: all.every((list) => !list.hasValue),
  );
});

/// Fetches everything on Home again.
void refreshHome(void Function(ProviderOrFamily) invalidate) {
  invalidate(ordersProvider);
  invalidate(myOfferRequestsProvider);
  invalidate(lotsProvider);
  invalidateReceived(invalidate);
}
