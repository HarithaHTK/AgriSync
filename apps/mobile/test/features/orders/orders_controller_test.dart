import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/order_fakes.dart';

const _refused = AppFailure(
  FailureKind.invalid,
  serverMessages: ['This order is already delivered.'],
);

void main() {
  late MockOrdersRepository orders;
  late ProviderContainer container;

  setUpAll(() => registerFallbackValue(SellerOrderStatus.ready));

  setUp(() async {
    orders = MockOrdersRepository();
    when(orders.list).thenAnswer(
      (_) async => [
        testOrder(id: 'done', status: 'DELIVERED'),
        testOrder(id: 'later', date: '2030-04-01'),
        testOrder(id: 'next', status: 'READY'),
      ],
    );
    when(() => orders.setStatus(any(), any())).thenAnswer((_) async {});
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser());
    container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
        authRepositoryProvider.overrideWithValue(auth),
        ordersRepositoryProvider.overrideWithValue(orders),
      ],
    );
    addTearDown(container.dispose);
    container.listen(sessionProvider, (_, _) {});
    await container.read(sessionProvider.future);
    container
      ..listen(ordersProvider, (_, _) {})
      ..listen(orderControllerProvider, (_, _) {});
    await container.read(ordersProvider.future);
  });

  test('open orders come first, the next delivery at the top', () async {
    final list = await container.read(ordersProvider.future);
    expect([for (final order in list) order.id], ['next', 'later', 'done']);
  });

  test('saving fetches the orders again', () async {
    clearInteractions(orders);
    final saved = await container
        .read(orderControllerProvider.notifier)
        .setStatus('next', SellerOrderStatus.delivered);
    expect(saved, isTrue);
    verify(orders.list).called(1);
  });

  test('a refusal is kept, and the orders are fetched again', () async {
    clearInteractions(orders);
    when(() => orders.setStatus(any(), any())).thenThrow(_refused);
    final saved = await container
        .read(orderControllerProvider.notifier)
        .setStatus('next', SellerOrderStatus.delivered);
    expect(saved, isFalse);
    expect(container.read(orderControllerProvider).failure, _refused);
    verify(orders.list).called(1);
  });

  test('a second tap while sending is ignored', () async {
    final controller = container.read(orderControllerProvider.notifier);
    final first = controller.setStatus('next', SellerOrderStatus.ready);
    expect(
      await controller.setStatus('next', SellerOrderStatus.ready),
      isFalse,
    );
    expect(await first, isTrue);
    verify(() => orders.setStatus(any(), any())).called(1);
  });

  test('adding a supplier or asking the market refetches too', () async {
    const piece = CreateOrderPieceRequest(
      supplierName: 'Sunil',
      quantity: 10,
      date: '2030-03-10',
    );
    when(() => orders.addSupplier('next', piece)).thenAnswer((_) async {});
    when(() => orders.askMarket('next', [MarketRole.supplier]))
        .thenAnswer((_) async {});
    clearInteractions(orders);

    final controller = container.read(orderControllerProvider.notifier);
    expect(await controller.addSupplier('next', piece), isTrue);
    expect(await controller.askMarket('next', [MarketRole.supplier]), isTrue);
    verify(orders.list).called(2);
  });
}
