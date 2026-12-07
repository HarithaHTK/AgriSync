import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/market/data/market_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The open needs on the market.
final needsProvider = AsyncNotifierProvider<NeedsController, List<FeedPost>>(
  NeedsController.new,
);

class NeedsController extends AsyncNotifier<List<FeedPost>> {
  @override
  Future<List<FeedPost>> build() {
    // Loaded again for the next person who signs in.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    return ref.watch(marketRepositoryProvider).openNeeds();
  }
}

/// Your supply requests that are awaiting review, by post.
///
/// Only an extra on the market screens: if they can't be loaded, the needs
/// still show, and the server still refuses a second request.
final pendingRequestsProvider = Provider<Map<String, List<SupplyRequest>>>((
  ref,
) {
  final byPost = <String, List<SupplyRequest>>{};
  for (final request
      in ref.watch(myRequestsProvider).value ?? const <SupplyRequest>[]) {
    final postId = request.postId;
    if (request.status == SupplyRequestStatus.pending && postId != null) {
      (byPost[postId] ??= []).add(request);
    }
  }
  return byPost;
});

final myRequestsProvider =
    AsyncNotifierProvider<MyRequestsController, List<SupplyRequest>>(
      MyRequestsController.new,
    );

class MyRequestsController extends AsyncNotifier<List<SupplyRequest>> {
  @override
  Future<List<SupplyRequest>> build() {
    ref.watch(sessionProvider.select((session) => session.value?.id));
    return ref.watch(marketRepositoryProvider).myRequests();
  }
}

final sendRequestControllerProvider =
    NotifierProvider.autoDispose<SendRequestController, SendState>(
      SendRequestController.new,
    );

class SendRequestController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  /// True if the request was sent.
  Future<bool> send(SendSupplyRequestRequest request) async {
    if (state.busy) return false;
    state = const SendState(busy: true);
    // Kept in hand, so the lists are refreshed even if the screen is closed.
    final container = ref.container;
    try {
      await ref.read(marketRepositoryProvider).send(request);
      if (ref.mounted) state = const SendState();
      return true;
    } on AppFailure catch (failure) {
      if (ref.mounted) state = SendState(failure: failure);
      return false;
    } finally {
      // After a failure too: the post may have changed, or a timed out send
      // may have arrived.
      container
        ..invalidate(needsProvider)
        ..invalidate(myRequestsProvider);
    }
  }
}
