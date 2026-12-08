import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/assistant/application/assistant_controller.dart';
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
  late List<StreamController<AnswerSoFar>> answers;

  setUp(() async {
    answers = [];
    assistant = fakeAssistant();
    when(() => assistant.ask(any())).thenAnswer((_) {
      answers.add(StreamController<AnswerSoFar>());
      return answers.last.stream;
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
    container.listen(assistantControllerProvider, (_, _) {});
  });

  Conversation state() => container.read(assistantControllerProvider);
  AssistantController controller() =>
      container.read(assistantControllerProvider.notifier);
  List<String> said() => [for (final m in state().messages) m.text];

  test('shows the answer as it comes, then keeps it', () async {
    controller().ask('  Hi  ');
    expect(said(), ['Hi']);
    expect(state().busy, isTrue);

    answers.single.add((text: 'Hel', reading: false));
    await pumpEventQueue();
    expect(state().answer?.text, 'Hel');

    answers.single.add((text: 'Hello', reading: false));
    await answers.single.close();
    await pumpEventQueue();
    expect(state().busy, isFalse);
    expect(said(), ['Hi', 'Hello']);
    expect(state().messages.last.role, AssistantMessageRole.model);
  });

  test('asks one thing at a time, and never nothing', () {
    controller()
      ..ask('   ')
      ..ask('One')
      ..ask('Two');
    expect(said(), ['One']);
    verify(() => assistant.ask(any())).called(1);
  });

  test('without an answer, the question can be asked again', () async {
    controller().ask('Hi');
    answers.single.addError(_offline);
    await pumpEventQueue();
    expect(said(), ['Hi']);
    expect(state().failure, _offline);
    expect(state().canRetry, isTrue);

    controller().retry();
    expect(said(), ['Hi']);
    expect(state().failure, isNull);
    expect(answers, hasLength(2));
  });

  test('part of an answer is kept, with the reason', () async {
    controller().ask('Hi');
    answers.single
      ..add((text: 'Hel', reading: false))
      ..addError(_offline);
    await pumpEventQueue();
    expect(said(), ['Hi', 'Hel']);
    expect(state().failure, _offline);
    expect(state().canRetry, isFalse);
  });

  test('clearing stops the answer', () async {
    controller().ask('Hi');
    await pumpEventQueue();
    controller().clear();
    expect(answers.single.hasListener, isFalse);
    expect(said(), isEmpty);
    expect(state().busy, isFalse);
  });

  test('signing out forgets the conversation', () async {
    controller().ask('Hi');
    await pumpEventQueue();
    await container.read(sessionProvider.notifier).signOut();
    await pumpEventQueue();
    expect(said(), isEmpty);
    expect(answers.single.hasListener, isFalse);
  });
}
