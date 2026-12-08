import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:mocktail/mocktail.dart';

import 'market_fakes.dart';
import 'order_fakes.dart';
import 'stock_fakes.dart';

/// Everything Home lists, with nothing in it.
List<Override> quietHome() {
  final orders = MockOrdersRepository();
  when(orders.list).thenAnswer((_) async => []);
  final stock = MockStockRepository();
  when(stock.lots).thenAnswer((_) async => []);
  final requests = MockRequestsRepository();
  when(requests.offerRequests).thenAnswer((_) async => []);
  when(requests.receivedSupplyRequests).thenAnswer((_) async => []);
  when(requests.receivedOfferRequests).thenAnswer((_) async => []);
  return [
    ordersRepositoryProvider.overrideWithValue(orders),
    stockRepositoryProvider.overrideWithValue(stock),
    requestsRepositoryProvider.overrideWithValue(requests),
  ];
}
