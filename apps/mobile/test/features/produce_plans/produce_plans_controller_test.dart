import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/produce_plans/application/produce_plans_controller.dart';
import 'package:agrisync/features/produce_plans/data/produce_plans_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/produce_fakes.dart';

const _harvest = UpdateProducePlanStatusRequest(
  status: ProducePlanStatus.harvested,
  harvestedQuantity: 50,
);

const _conflict = AppFailure(
  FailureKind.conflict,
  serverMessages: ['You sold 100 kg. Confirm the shortfall to go ahead.'],
);

void main() {
  late MockProducePlansRepository produce;
  late ProviderContainer container;

  setUpAll(() => registerFallbackValue(_harvest));

  setUp(() {
    produce = MockProducePlansRepository();
    when(produce.list).thenAnswer((_) async => [testPlan()]);
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser());
    container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
        authRepositoryProvider.overrideWithValue(auth),
        producePlansRepositoryProvider.overrideWithValue(produce),
      ],
    );
    addTearDown(container.dispose);
  });

  Future<StatusOutcome> save([
    UpdateProducePlanStatusRequest request = _harvest,
  ]) async {
    container
      ..listen(producePlansProvider, (_, _) {})
      ..listen(cropStatusControllerProvider, (_, _) {});
    await pumpEventQueue();
    clearInteractions(produce);
    return container
        .read(cropStatusControllerProvider.notifier)
        .save('plan-1', request);
  }

  void refuse(AppFailure failure) =>
      when(() => produce.setStatus(any(), any())).thenThrow(failure);

  test('a saved status refetches the crops', () async {
    when(() => produce.setStatus(any(), any()))
        .thenAnswer((_) async => testPlan(status: 'HARVESTED'));

    expect(await save(), isA<StatusSaved>());
    verify(produce.list).called(1);
  });

  test('a conflict on a harvest is a question', () async {
    refuse(_conflict);
    final outcome = await save();

    expect(outcome, isA<StatusNeedsConfirmation>());
    expect(container.read(cropStatusControllerProvider).failure, isNull);
  });

  test('a conflict is a reason if the crop is already harvested', () async {
    refuse(_conflict);
    var calls = 0;
    when(produce.list).thenAnswer(
      (_) async => [testPlan(status: calls++ == 0 ? 'GROWING' : 'HARVESTED')],
    );

    expect(await save(), isA<StatusNotSaved>());
    expect(
      container.read(cropStatusControllerProvider).failure,
      same(_conflict),
    );
  });

  test('a conflict after confirming is a reason', () async {
    refuse(_conflict);
    final outcome = await save(
      const UpdateProducePlanStatusRequest(
        status: ProducePlanStatus.harvested,
        confirmShortfall: true,
      ),
    );

    expect(outcome, isA<StatusNotSaved>());
  });

  test('no connection is a reason', () async {
    refuse(const AppFailure(FailureKind.connection));

    expect(await save(), isA<StatusNotSaved>());
    expect(
      container.read(cropStatusControllerProvider).failure?.kind,
      FailureKind.connection,
    );
  });
}
