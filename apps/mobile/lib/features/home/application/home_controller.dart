import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/assistant/application/assistant_controller.dart';
import 'package:agrisync/features/assistant/application/brief_controller.dart';
import 'package:agrisync/features/home/data/home_repository.dart';
import 'package:agrisync/features/insights/application/insights_controller.dart';
import 'package:agrisync/features/notifications/application/notifications_controller.dart';
import 'package:agrisync/features/weather/application/weather_controller.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// What needs you now. The server decides what that is.
final homeProvider = AsyncNotifierProvider<Home, HomeSummary>(Home.new);

class Home extends AsyncNotifier<HomeSummary> {
  @override
  Future<HomeSummary> build() {
    // Loaded again for the next person who signs in.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    return ref.watch(homeRepositoryProvider).summary();
  }
}

/// Fetches everything on Home again. The brief only if it is old.
void refreshHome(ProviderContainer container) {
  container
    ..invalidate(homeProvider)
    ..invalidate(assistantStatusProvider)
    ..invalidate(unreadCountProvider)
    ..invalidate(weatherProvider)
    ..read(briefControllerProvider.notifier).refreshIfOld();
  refreshCharts(container);
}

extension HomeSummaryState on HomeSummary {
  bool get isEmpty =>
      alerts.total +
          ordersAtRisk.total +
          dealsAtRisk.total +
          requestsToAnswer.total +
          ordersDue.total +
          harvests.total +
          lotsToCheck.total +
          needs.total ==
      0;
}
