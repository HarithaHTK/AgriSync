import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/requests/application/request_entry.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/market_fakes.dart';

void main() {
  late MockRequestsRepository requests;
  late ProviderContainer container;

  setUp(() {
    requests = MockRequestsRepository();
    when(requests.supplyRequests).thenAnswer((_) async => [testRequest()]);
    when(requests.offerRequests).thenAnswer((_) async => [testOfferRequest()]);
    when(() => requests.withdrawSupplyRequest(any())).thenAnswer((_) async {});
    when(() => requests.withdrawOfferRequest(any())).thenAnswer((_) async {});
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
  });

  /// Keeps the list alive, as the screen does.
  Future<void> watch() async {
    container
      ..listen(myRequestsProvider, (_, _) {})
      ..listen(withdrawControllerProvider, (_, _) {});
    await pumpEventQueue();
  }

  List<RequestEntry> list() => container.read(myRequestsProvider).requireValue;

  Future<bool> withdraw(RequestEntry request) =>
      container.read(withdrawControllerProvider.notifier).withdraw(request);

  test('puts both kinds in one list, newest first', () async {
    await watch();
    expect(list().map((r) => r.id), ['offer-request-1', 'request-1']);
  });

  test('fails as a whole, keeping the reason', () async {
    when(requests.offerRequests)
        .thenThrow(const AppFailure(FailureKind.connection));
    await watch();
    final error = container.read(myRequestsProvider).error!;
    expect(AppFailure.from(error).kind, FailureKind.connection);
  });

  test('withdraws each kind its own way, then refetches', () async {
    await watch();
    clearInteractions(requests);

    final [offer, supply] = list();
    expect(await withdraw(offer), isTrue);
    verify(() => requests.withdrawOfferRequest('offer-request-1')).called(1);
    expect(await withdraw(supply), isTrue);
    verify(() => requests.withdrawSupplyRequest('request-1')).called(1);
    verify(requests.supplyRequests).called(2);
    verify(requests.offerRequests).called(2);
  });

  test('a refused withdrawal keeps the reason and refetches', () async {
    when(() => requests.withdrawSupplyRequest(any())).thenThrow(
      const AppFailure(
        FailureKind.invalid,
        serverMessages: ['This request is already accepted.'],
      ),
    );
    await watch();
    when(requests.supplyRequests)
        .thenAnswer((_) async => [testRequest(status: 'ACCEPTED')]);

    expect(await withdraw(list().last), isFalse);
    final state = container.read(withdrawControllerProvider);
    expect(state.busy, isFalse);
    expect(state.failure?.serverMessages, [
      'This request is already accepted.',
    ]);
    expect(list().last.status, 'ACCEPTED');
  });
}
