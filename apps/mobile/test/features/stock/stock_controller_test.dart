import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/offers/data/offers_repository.dart';
import 'package:agrisync/features/stock/application/stock_controller.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/offer_fakes.dart';
import '../../helpers/stock_fakes.dart';

const _refused = AppFailure(
  FailureKind.conflict,
  serverMessages: ['This lot changed meanwhile. Reload and try again.'],
);
const _discard = DiscardStockRequest(quantity: 5, reason: 'Bruised');

void main() {
  late MockStockRepository stock;
  late ProviderContainer container;

  setUpAll(() => registerFallbackValue(_discard));

  setUp(() async {
    stock = MockStockRepository();
    when(stock.lots).thenAnswer((_) async => [testLot()]);
    when(() => stock.lots(used: true)).thenAnswer(
      (_) async => [testLot(id: 'old', state: 'DEPLETED', remaining: 0)],
    );
    when(() => stock.discard(any(), any())).thenAnswer((_) async {});
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser());
    final offers = MockOffersRepository();
    when(offers.mine).thenAnswer((_) async => []);
    container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
        authRepositoryProvider.overrideWithValue(auth),
        offersRepositoryProvider.overrideWithValue(offers),
        stockRepositoryProvider.overrideWithValue(stock),
      ],
    );
    addTearDown(container.dispose);
    container.listen(sessionProvider, (_, _) {});
    await container.read(sessionProvider.future);
    container
      ..listen(lotsProvider, (_, _) {})
      ..listen(lotControllerProvider, (_, _) {})
      ..listen(findLotControllerProvider, (_, _) {});
    await container.read(lotsProvider.future);
  });

  Future<List<StockLot>> listWith(String id) {
    container.listen(lotListProvider(id), (_, _) {});
    return container.read(lotListProvider(id).future);
  }

  test('a lot in stock is found without asking for used up lots', () async {
    expect((await listWith('lot-1')).single.id, 'lot-1');
    verifyNever(() => stock.lots(used: true));
  });

  test('a used up lot is looked for among the used up', () async {
    expect((await listWith('old')).single.id, 'old');
  });

  test('saving fetches the lots again', () async {
    clearInteractions(stock);
    final saved = await container
        .read(lotControllerProvider.notifier)
        .discard('lot-1', _discard);
    expect(saved, isTrue);
    verify(stock.lots).called(1);
  });

  test('a refusal is kept, and the lots are fetched again', () async {
    clearInteractions(stock);
    when(() => stock.discard(any(), any())).thenThrow(_refused);
    final saved = await container
        .read(lotControllerProvider.notifier)
        .discard('lot-1', _discard);
    expect(saved, isFalse);
    expect(container.read(lotControllerProvider).failure, _refused);
    expect(container.read(lotControllerProvider).busy, isFalse);
    verify(stock.lots).called(1);
  });

  test('a second tap while sending is ignored', () async {
    final controller = container.read(lotControllerProvider.notifier);
    final first = controller.discard('lot-1', _discard);
    expect(await controller.discard('lot-1', _discard), isFalse);
    expect(await first, isTrue);
    verify(() => stock.discard(any(), any())).called(1);
  });

  test('finding a code gives the lot id, or the reason', () async {
    when(() => stock.findByCode('LOT-1'))
        .thenAnswer((_) async => testLot(id: 'found'));
    when(() => stock.findByCode('NOPE'))
        .thenThrow(const AppFailure(FailureKind.notFound));
    final controller = container.read(findLotControllerProvider.notifier);

    expect(await controller.find('LOT-1'), 'found');
    expect(await controller.find('NOPE'), isNull);
    expect(
      container.read(findLotControllerProvider).failure?.kind,
      FailureKind.notFound,
    );
  });
}
