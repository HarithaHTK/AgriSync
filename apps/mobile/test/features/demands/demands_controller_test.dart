import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/demands/application/demands_controller.dart';
import 'package:agrisync/features/demands/data/demands_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/demand_fakes.dart';

void main() {
  late MockDemandsRepository demands;
  late ProviderContainer container;

  setUp(() {
    demands = MockDemandsRepository();
    when(demands.list).thenAnswer((_) async => [testDemand()]);
    container = ProviderContainer.test(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
        authRepositoryProvider.overrideWithValue(MockAuthRepository()),
        demandsRepositoryProvider.overrideWithValue(demands),
      ],
    )..listen(demandControllerProvider, (_, _) {});
  });

  DemandController controller() =>
      container.read(demandControllerProvider.notifier);

  test('puts what is still being filled first, soonest first', () async {
    when(demands.list).thenAnswer(
      (_) async => [
        testDemand(id: 'later', start: '2030-05-01', end: '2030-05-07'),
        testDemand(id: 'done', status: 'FULFILLED'),
        testDemand(id: 'soon'),
        testDemand(id: 'past', start: '2020-01-01', end: '2020-01-07'),
      ],
    );

    final list = await container.read(demandsProvider.future);

    expect(list.map((demand) => demand.id), ['soon', 'later', 'done', 'past']);
  });

  test('publishes and loads the demands again', () async {
    when(() => demands.publish(any(), any())).thenAnswer((_) async {});

    final saved = await controller().publish('demand-1', [MarketRole.seller]);

    expect(saved, isTrue);
    expect(container.read(demandControllerProvider).busy, isFalse);
    verify(demands.list).called(1);
  });

  test('keeps the reason after a failure', () async {
    when(
      () => demands.publish(any(), any()),
    ).thenAnswer((_) async => throw const AppFailure(FailureKind.connection));

    final saved = await controller().publish('demand-1', [MarketRole.seller]);

    expect(saved, isFalse);
    expect(
      container.read(demandControllerProvider).failure?.kind,
      FailureKind.connection,
    );
  });

  test("a second tap doesn't send twice", () async {
    final answer = Completer<void>();
    when(() => demands.publish(any(), any())).thenAnswer((_) => answer.future);

    final first = controller().publish('demand-1', [MarketRole.seller]);
    final second = await controller().publish('demand-1', [MarketRole.seller]);
    answer.complete();
    await first;

    expect(second, isFalse);
    verify(() => demands.publish(any(), any())).called(1);
  });
}
