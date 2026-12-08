import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/assistant/application/assistant_controller.dart';
import 'package:agrisync/features/assistant/data/assistant_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class BriefState {
  const BriefState({this.brief, this.writing = false, this.failure});

  /// Null until the first words arrive. While [writing], parts of it may still
  /// be empty.
  final DailyBrief? brief;

  final bool writing;

  /// Why there is no brief, or no newer one.
  final AppFailure? failure;
}

/// Today's brief. Nothing is asked for unless the server has AI set up and the
/// person wants briefs.
final briefControllerProvider = NotifierProvider<BriefController, BriefState>(
  BriefController.new,
);

class BriefController extends Notifier<BriefState> {
  /// The server writes a new one after this long.
  static const _keptFor = Duration(minutes: 30);

  StreamSubscription<DailyBrief>? _reading;

  @override
  BriefState build() {
    // Loaded again for the next person who signs in.
    final person = ref.watch(
      sessionProvider.select((session) => session.value?.id),
    );
    final wanted = ref.watch(assistantStatusProvider.select(_wantsBriefs));
    ref.onDispose(() {
      unawaited(_reading?.cancel());
      _reading = null;
    });
    if (person == null || !wanted) return const BriefState();
    _read();
    return const BriefState(writing: true);
  }

  /// Asks again if there is no brief, or it is old.
  void refreshIfOld() {
    final written = state.brief?.generatedAt;
    if (written == null || DateTime.now().difference(written) > _keptFor) {
      _reload();
    }
  }

  /// Asks for a new brief now.
  void writeAgain() => _reload(rewrite: true);

  void _reload({bool rewrite = false}) {
    if (state.writing || !_wantsBriefs(ref.read(assistantStatusProvider))) {
      return;
    }
    final earlier = state.brief;
    state = BriefState(brief: earlier, writing: true);
    _read(rewrite: rewrite, earlier: earlier);
  }

  void _read({bool rewrite = false, DailyBrief? earlier}) {
    _reading = ref
        .read(assistantRepositoryProvider)
        .brief(rewrite: rewrite)
        .listen(
          (brief) {
            // The earlier one stays until there is something to read.
            if (brief.headline.isEmpty) return;
            state = BriefState(brief: brief, writing: true);
          },
          onError: (Object error) => state = BriefState(
            // Half a brief is no use.
            brief: earlier,
            failure: AppFailure.from(error),
          ),
          onDone: () => state = BriefState(brief: state.brief),
          cancelOnError: true,
        );
  }
}

/// While reloading for another person, the value is still the last person's.
bool _wantsBriefs(AsyncValue<AssistantStatus> status) =>
    !status.isReloading && (status.value?.briefs ?? false);
