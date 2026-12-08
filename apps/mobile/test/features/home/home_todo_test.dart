import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/home/application/home_todo.dart';
import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/market_fakes.dart';
import '../../helpers/order_fakes.dart';
import '../../helpers/stock_fakes.dart';

const _offline = AppFailure(FailureKind.connection);

void main() {
  late MockOrdersRepository orders;
  late MockRequestsRepository requests;
  late MockStockRepository stock;

  setUp(() {
    orders = MockOrdersRepository();
    when(orders.list).thenAnswer((_) async => []);
    requests = MockRequestsRepository();
    when(requests.offerRequests).thenAnswer((_) async => []);
    when(requests.receivedSupplyRequests).thenAnswer((_) async => []);
    when(requests.receivedOfferRequests).thenAnswer((_) async => []);
    stock = MockStockRepository();
    when(stock.lots).thenAnswer((_) async => []);
  });

  Future<HomeTodo> load() async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser());
    final container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
        authRepositoryProvider.overrideWithValue(auth),
        ordersRepositoryProvider.overrideWithValue(orders),
        requestsRepositoryProvider.overrideWithValue(requests),
        stockRepositoryProvider.overrideWithValue(stock),
      ],
    );
    addTearDown(container.dispose);
    container.listen(sessionProvider, (_, _) {});
    await container.read(sessionProvider.future);
    container.listen(homeTodoProvider, (_, _) {});
    await pumpEventQueue();
    return container.read(homeTodoProvider);
  }

  test('keeps only what needs doing', () async {
    when(orders.list).thenAnswer(
      (_) async => [
        testOrder(id: 'due'),
        testOrder(id: 'failed', planRisk: 'FAILED'),
        testOrder(id: 'unwanted', supplyStatus: 'CANCELLED'),
        testOrder(id: 'done', status: 'DELIVERED'),
      ],
    );
    when(requests.receivedSupplyRequests).thenAnswer(
      (_) async => [testRequest(), testRequest(id: 'x', status: 'ACCEPTED')],
    );
    when(requests.offerRequests).thenAnswer(
      (_) async => [
        testOfferRequest(id: 'fine'),
        testOfferRequest(id: 'short', planRisk: 'SHORTFALL'),
      ],
    );
    when(stock.lots).thenAnswer(
      (_) async => [
        testLot(id: 'fresh'),
        testLot(id: 'unchecked', state: 'AWAITING_INSPECTION'),
        testLot(id: 'soon', state: 'EXPIRING'),
        testLot(id: 'old', state: 'EXPIRED'),
        testLot(id: 'spare', state: 'EXTRA'),
      ],
    );

    final todo = await load();
    expect([for (final o in todo.ordersDue) o.id], ['due']);
    expect([for (final o in todo.ordersAtRisk) o.id], ['failed', 'unwanted']);
    expect([for (final r in todo.dealsAtRisk) r.id], ['short']);
    expect(todo.toAnswer.single.id, 'request-1');
    expect([for (final l in todo.stock) l.id], ['unchecked', 'soon', 'old']);
    expect(todo.failure, isNull);
  });

  test('one list failing keeps the others, and says why', () async {
    when(stock.lots).thenThrow(_offline);
    when(orders.list).thenAnswer((_) async => [testOrder()]);
    final todo = await load();
    expect(todo.ordersDue, hasLength(1));
    expect(todo.failure, _offline);
    expect(todo.nothingLoaded, isFalse);
  });

  test('knows when nothing could be loaded', () async {
    when(orders.list).thenThrow(_offline);
    when(requests.offerRequests).thenThrow(_offline);
    when(requests.receivedSupplyRequests).thenThrow(_offline);
    when(stock.lots).thenThrow(_offline);
    final todo = await load();
    expect(todo.nothingLoaded, isTrue);
    expect(todo.failure, _offline);
  });
}
