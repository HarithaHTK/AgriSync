import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/features/assistant/data/assistant_repository.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:mocktail/mocktail.dart';

class MockAssistantRepository extends Mock implements AssistantRepository {}

/// A server with AI set up or not.
MockAssistantRepository fakeAssistant({
  bool enabled = true,
  bool briefs = false,
}) {
  final assistant = MockAssistantRepository();
  when(
    assistant.status,
  ).thenAnswer((_) async => AssistantStatus(enabled: enabled, briefs: briefs));
  return assistant;
}

Override noAssistant() => assistantRepositoryProvider.overrideWithValue(
  fakeAssistant(enabled: false),
);
