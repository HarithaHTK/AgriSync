import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/server_events.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final assistantRepositoryProvider = Provider<AssistantRepository>(
  (ref) => AssistantRepository(ref.watch(apiProvider), ref.watch(dioProvider)),
);

/// An answer while it is written: the text so far, and whether the assistant
/// is looking something up.
typedef AnswerSoFar = ({String text, bool reading});

class AssistantRepository {
  AssistantRepository(this._api, this._dio);

  /// What the server takes in one go.
  static const maxMessages = 30;
  static const maxCharacters = 4000;

  final AgriSyncApi _api;
  final Dio _dio;

  Future<AssistantStatus> status() =>
      apiCall(() => _api.assistant.getAssistantStatus());

  /// Answers the last of [messages], which is the person's.
  Stream<AnswerSoFar> ask(List<AssistantMessage> messages) {
    var text = '';
    return serverEvents(
      _dio,
      '/api/assistant/chat/stream',
      method: 'POST',
      body: AssistantChatRequest(
        messages: _latest(messages),
        client: ClientType.mobile,
      ).toJson(),
    ).map((event) {
      final (:name, :data) = event;
      text = switch (name) {
        'delta' => text + (data['text'] as String? ?? ''),
        'done' => data['reply'] as String? ?? text,
        _ => text,
      };
      return (text: text, reading: name == 'tool');
    });
  }

  /// Today's brief, growing as it is written. The server keeps it for a while;
  /// [rewrite] asks for a new one.
  Stream<DailyBrief> brief({bool rewrite = false}) => serverEvents(
    _dio,
    '/api/assistant/brief/stream',
    query: {if (rewrite) 'refresh': 'true'},
  ).map((event) => DailyBrief.fromJson(event.data));

  /// The end of the conversation, starting with something the person said.
  static List<AssistantMessage> _latest(List<AssistantMessage> messages) => [
    for (final message
        in messages
            .skip(
              messages.length > maxMessages ? messages.length - maxMessages : 0,
            )
            .skipWhile((m) => m.role != AssistantMessageRole.user))
      message.text.length <= maxCharacters
          ? message
          : AssistantMessage(
              role: message.role,
              text: message.text.substring(0, maxCharacters),
            ),
  ];
}
