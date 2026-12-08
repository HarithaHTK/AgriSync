import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/assistant/data/assistant_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Whether the server has AI set up, and whether this person wants briefs.
final assistantStatusProvider = FutureProvider<AssistantStatus>((ref) {
  ref.watch(sessionProvider.select((session) => session.value?.id));
  return ref.watch(assistantRepositoryProvider).status();
});

class Conversation {
  const Conversation({this.messages = const [], this.answer, this.failure});

  /// What was said, oldest first.
  final List<AssistantMessage> messages;

  /// The answer being written, or null when none is.
  final AnswerSoFar? answer;

  /// Why the last answer is missing or cut short.
  final AppFailure? failure;

  bool get busy => answer != null;

  /// The last question has no answer at all.
  bool get canRetry =>
      !busy && messages.lastOrNull?.role == AssistantMessageRole.user;
}

/// The conversation with the assistant. Kept only in memory, until the person
/// clears it, signs out or closes the app.
final assistantControllerProvider =
    NotifierProvider<AssistantController, Conversation>(
      AssistantController.new,
    );

class AssistantController extends Notifier<Conversation> {
  StreamSubscription<AnswerSoFar>? _answering;

  @override
  Conversation build() {
    // The next person starts afresh.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    ref.onDispose(_stop);
    return const Conversation();
  }

  /// Does nothing while an answer is being written.
  void ask(String question) {
    final text = question.trim();
    if (state.busy || text.isEmpty) return;
    _answer([
      ...state.messages,
      AssistantMessage(role: AssistantMessageRole.user, text: text),
    ]);
  }

  /// Asks the last question again, after it got no answer.
  void retry() {
    if (state.canRetry) _answer(state.messages);
  }

  void clear() {
    _stop();
    state = const Conversation();
  }

  void _stop() {
    unawaited(_answering?.cancel());
    _answering = null;
  }

  void _answer(List<AssistantMessage> messages) {
    state = Conversation(
      messages: messages,
      answer: (text: '', reading: false),
    );
    // What was written stays, even if the rest never comes.
    void finish([AppFailure? failure]) {
      _answering = null;
      final text = state.answer?.text.trim() ?? '';
      state = Conversation(
        messages: [
          ...messages,
          if (text.isNotEmpty)
            AssistantMessage(role: AssistantMessageRole.model, text: text),
        ],
        failure: failure,
      );
    }

    _answering = ref
        .read(assistantRepositoryProvider)
        .ask(messages)
        .listen(
          (answer) => state = Conversation(messages: messages, answer: answer),
          onError: (Object error) => finish(AppFailure.from(error)),
          onDone: finish,
          cancelOnError: true,
        );
  }
}
