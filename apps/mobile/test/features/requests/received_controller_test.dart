import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/requests/application/received_controller.dart';
import 'package:agrisync/features/requests/application/request_entry.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/market_fakes.dart';

const _over = AppFailure(
  FailureKind.conflict,
  serverMessages: ['That is over what you still need.'],
);
const _handled = AppFailure(
  FailureKind.invalid,
  serverMessages: ['This request is already withdrawn.'],
);

void main() {
  late MockRequestsRepository requests;
  late ProviderContainer container;

  setUp(() async {
    requests = MockRequestsRepository();
    when(requests.receivedSupplyRequests)
        .thenAnswer((_) async => [testRequest()]);
    when(requests.receivedOfferRequests).thenAnswer(
      (_) async => [
        testOfferRequest(
          status: 'ACCEPTED',
          createdAt: '2030-02-01T00:00:00.000Z',
        ),
      ],
    );
    when(() => requests.acceptSupplyRequest(any(), force: any(named: 'force')))
        .thenAnswer((_) async {});
    when(() => requests.rejectOfferRequest(any(), any()))
        .thenAnswer((_) async {});
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser());
    container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
        authRepositoryProvider.overrideWithValue(auth),
        requestsRepositoryProvider.overrideWithValue(requests),
      ],
    );
    addTearDown(container.dispose);
    container
      ..listen(receivedRequestsProvider, (_, _) {})
      ..listen(decideControllerProvider, (_, _) {});
    await pumpEventQueue();
    clearInteractions(requests);
  });

  Future<DecideOutcome> accept({bool force = false}) => container
      .read(decideControllerProvider.notifier)
      .accept(SupplyEntry(testRequest()), force: force);

  void refuse(AppFailure failure) => when(
    () => requests.acceptSupplyRequest(any(), force: any(named: 'force')),
  ).thenThrow(failure);

  void expectRefetched() {
    verify(requests.receivedSupplyRequests).called(1);
    verify(requests.receivedOfferRequests).called(1);
  }

  test('those waiting for you come first', () async {
    final list = await container.read(receivedRequestsProvider.future);
    expect(list.map((r) => r.status), ['PENDING', 'ACCEPTED']);
  });

  test('accepting refetches both kinds', () async {
    expect(await accept(), isA<Decided>());
    expectRefetched();
  });

  test('rejecting sends the reason', () async {
    final outcome = await container
        .read(decideControllerProvider.notifier)
        .reject(OfferEntry(testOfferRequest()), 'Sold already');

    expect(outcome, isA<Decided>());
    verify(() => requests.rejectOfferRequest('offer-request-1', 'Sold already'))
        .called(1);
  });

  test("one someone else handled keeps the server's reason", () async {
    refuse(_handled);

    expect(await accept(), isA<NotDecided>());
    expect(container.read(decideControllerProvider).failure, same(_handled));
    expectRefetched();
  });

  test('a conflict on a waiting request is a question', () async {
    refuse(_over);

    expect(await accept(), isA<DecideNeedsConfirmation>());
    expect(container.read(decideControllerProvider).failure, isNull);
  });

  test('a conflict after confirming is a reason', () async {
    refuse(_over);

    expect(await accept(force: true), isA<NotDecided>());
  });

  test('a conflict on a request no longer waiting is a reason', () async {
    refuse(_over);
    when(requests.receivedSupplyRequests)
        .thenAnswer((_) async => [testRequest(status: 'CANCELLED')]);

    expect(await accept(), isA<NotDecided>());
  });
}
