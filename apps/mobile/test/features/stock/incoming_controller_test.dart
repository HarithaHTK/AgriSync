import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/stock/application/incoming_controller.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/stock_fakes.dart';

const _request = ReceiveStockRequest(
  kind: ReceiveStockRequestKind.piece,
  id: 'in-1',
  mode: ReceiveStockRequestMode.stock,
);

void main() {
  late MockStockRepository stock;
  late ProviderContainer container;

  setUpAll(() => registerFallbackValue(_request));

  setUp(() {
    stock = MockStockRepository();
    when(stock.incoming).thenAnswer((_) async => [testIncoming()]);
    container = ProviderContainer.test(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
        authRepositoryProvider.overrideWithValue(MockAuthRepository()),
        stockRepositoryProvider.overrideWithValue(stock),
      ],
    )..listen(receiveControllerProvider, (_, _) {});
  });

  ReceiveController controller() =>
      container.read(receiveControllerProvider.notifier);

  test('gives back the lot and loads the list again', () async {
    when(() => stock.receive(any())).thenAnswer((_) async => testReceived());

    final result = await controller().receive(_request);

    expect(result?.lotCode, 'LOT-2030-0001');
    expect(container.read(receiveControllerProvider).busy, isFalse);
    verify(stock.incoming).called(1);
  });

  test('keeps the reason after a failure and loads again', () async {
    when(
      () => stock.receive(any()),
    ).thenAnswer((_) async => throw const AppFailure(FailureKind.connection));

    final result = await controller().receive(_request);

    expect(result, isNull);
    expect(
      container.read(receiveControllerProvider).failure?.kind,
      FailureKind.connection,
    );
    verify(stock.incoming).called(1);
  });

  test("a second tap doesn't receive twice", () async {
    final answer = Completer<ReceiveStockResult>();
    when(() => stock.receive(any())).thenAnswer((_) => answer.future);

    final first = controller().receive(_request);
    final second = await controller().receive(_request);
    answer.complete(testReceived());
    await first;

    expect(second, isNull);
    verify(() => stock.receive(any())).called(1);
  });
}
