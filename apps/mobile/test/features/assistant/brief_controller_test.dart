import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/assistant/application/assistant_controller.dart';
import 'package:agrisync/features/assistant/application/brief_controller.dart';
import 'package:agrisync/features/assistant/data/assistant_repository.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/assistant_fakes.dart';
import '../../helpers/auth_fakes.dart';

const _offline = AppFailure(FailureKind.connection);

void main() {
  late MockAssistantRepository assistant;
  late ProviderContainer container;
  late List<StreamController<DailyBrief>> briefs;

  Future<void> start({bool wanted = true}) async {
    briefs = [];
    assistant = fakeAssistant(briefs: wanted);
    when(() => assistant.brief(rewrite: any(named: 'rewrite'))).thenAnswer((_) {
      briefs.add(StreamController<DailyBrief>());
      return briefs.last.stream;
    });
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser());
    when(auth.signOut).thenAnswer((_) async {});
    container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
        authRepositoryProvider.overrideWithValue(auth),
        assistantRepositoryProvider.overrideWithValue(assistant),
      ],
    );
    addTearDown(container.dispose);
    await container.read(sessionProvider.future);
    container.listen(briefControllerProvider, (_, _) {});
    await pumpEventQueue();
  }

  BriefState state() => container.read(briefControllerProvider);
  BriefController controller() =>
      container.read(briefControllerProvider.notifier);

  Future<void> finish(DailyBrief brief) async {
    briefs.last.add(brief);
    await briefs.last.close();
    await pumpEventQueue();
  }

  test('shows the brief as it is written', () async {
    await start();
    expect(state().writing, isTrue);

    // Nothing to read yet.
    briefs.single.add(testBrief(headline: ''));
    await pumpEventQueue();
    expect(state().brief, isNull);

    briefs.single.add(testBrief(market: ''));
    await pumpEventQueue();
    expect(state().brief?.headline, 'Deliver the beans today.');
    expect(state().writing, isTrue);

    await finish(testBrief());
    expect(state().brief?.market, 'Okra is short.');
    expect(state().writing, isFalse);
  });

  test('asks for nothing when briefs are off', () async {
    await start(wanted: false);
    controller()
      ..refreshIfOld()
      ..writeAgain();
    expect(state().writing, isFalse);
    expect(briefs, isEmpty);
  });

  test('is asked for again only once it is old', () async {
    await start();
    await finish(testBrief());
    controller().refreshIfOld();
    expect(briefs, hasLength(1));

    controller().writeAgain();
    await finish(
      testBrief(at: DateTime.now().subtract(const Duration(hours: 1))),
    );
    controller()
      ..refreshIfOld()
      ..refreshIfOld();
    expect(briefs, hasLength(3));
    verify(() => assistant.brief(rewrite: true)).called(1);
  });

  test('checking the setting again does not ask again', () async {
    await start();
    await finish(testBrief());
    container.invalidate(assistantStatusProvider);
    await pumpEventQueue();
    expect(briefs, hasLength(1));
    expect(state().brief, isNotNull);
  });

  test('half a first brief is dropped, and can be asked for again', () async {
    await start();
    briefs.single
      ..add(testBrief(market: ''))
      ..addError(_offline);
    await pumpEventQueue();
    expect(state().brief, isNull);
    expect(state().failure, _offline);

    controller().refreshIfOld();
    expect(state().writing, isTrue);
    expect(briefs, hasLength(2));
  });

  test('the earlier brief stays when a new one fails', () async {
    await start();
    await finish(testBrief());
    controller().writeAgain();
    expect(state().brief, isNotNull);
    briefs.last
      ..add(testBrief(headline: 'Half'))
      ..addError(_offline);
    await pumpEventQueue();
    expect(state().brief?.headline, 'Deliver the beans today.');
    expect(state().failure, _offline);
    expect(state().writing, isFalse);
  });

  test("signing out drops it, and the next person's setting counts", () async {
    await start();
    await container.read(sessionProvider.notifier).signOut();
    await pumpEventQueue();
    expect(state().brief, isNull);
    expect(state().writing, isFalse);
    expect(briefs.single.hasListener, isFalse);

    when(assistant.status).thenAnswer(
      (_) async => const AssistantStatus(enabled: true, briefs: false),
    );
    container.invalidate(sessionProvider);
    await pumpEventQueue();
    expect(briefs, hasLength(1));
  });
}
