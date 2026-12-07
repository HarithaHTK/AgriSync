import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/market/application/market_controller.dart';
import 'package:agrisync/features/market/data/market_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/market_fakes.dart';

const _request = SendSupplyRequestRequest(
  postId: 'post-1',
  quantity: 30,
  unitPrice: 90,
  date: '2030-03-04',
);

void main() {
  late MockMarketRepository market;
  late MockRequestsRepository requests;
  late ProviderContainer container;

  setUpAll(() => registerFallbackValue(_request));

  setUp(() {
    market = MockMarketRepository();
    requests = MockRequestsRepository();
    when(market.openNeeds).thenAnswer((_) async => [testNeed()]);
    when(requests.supplyRequests).thenAnswer((_) async => [testRequest()]);
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser());
    container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
        authRepositoryProvider.overrideWithValue(auth),
        marketRepositoryProvider.overrideWithValue(market),
        requestsRepositoryProvider.overrideWithValue(requests),
      ],
    );
    addTearDown(container.dispose);
  });

  /// Keeps the lists alive, as the screens do.
  Future<void> watchLists() async {
    container
      ..listen(needsProvider, (_, _) {})
      ..listen(pendingRequestsProvider, (_, _) {})
      ..listen(sendRequestControllerProvider, (_, _) {});
    await pumpEventQueue();
  }

  Future<bool> send() =>
      container.read(sendRequestControllerProvider.notifier).send(_request);

  test('groups pending requests by post', () async {
    await watchLists();
    expect(container.read(pendingRequestsProvider).keys, ['post-1']);
  });

  test('a sent request refetches the needs and your requests', () async {
    when(() => market.send(any())).thenAnswer((_) async {});
    await watchLists();
    clearInteractions(market);
    clearInteractions(requests);

    expect(await send(), isTrue);
    await pumpEventQueue();
    verify(market.openNeeds).called(1);
    verify(requests.supplyRequests).called(1);
  });

  test('a refused request keeps the reason and refetches too', () async {
    when(() => market.send(any())).thenThrow(
      const AppFailure(FailureKind.conflict, serverMessages: ['Already sent.']),
    );
    await watchLists();
    clearInteractions(market);
    clearInteractions(requests);

    expect(await send(), isFalse);
    await pumpEventQueue();
    expect(
      container.read(sendRequestControllerProvider).failure?.serverMessages,
      ['Already sent.'],
    );
    verify(market.openNeeds).called(1);
    verify(requests.supplyRequests).called(1);
  });

  test('a second tap while sending does nothing', () async {
    when(() => market.send(any())).thenAnswer((_) async {});
    await watchLists();

    final first = send();
    expect(await send(), isFalse);
    await first;
    verify(() => market.send(any())).called(1);
  });
}
