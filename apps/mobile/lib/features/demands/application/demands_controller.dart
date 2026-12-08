import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/features/demands/data/demands_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Your demands: those still being filled first, soonest first, then the rest
/// as the server orders them.
final demandsProvider = AsyncNotifierProvider<Demands, List<Demand>>(
  Demands.new,
);

class Demands extends AsyncNotifier<List<Demand>> {
  @override
  Future<List<Demand>> build() async {
    // Loaded again for the next person who signs in.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    final demands = await ref.watch(demandsRepositoryProvider).list();
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    bool current(Demand demand) =>
        demand.status != DemandStatus.fulfilled &&
        demand.status != DemandStatus.over &&
        !parseDay(demand.periodEnd).isBefore(today);
    return [
      ...demands.where(current).toList()
        ..sort((a, b) => a.periodStart.compareTo(b.periodStart)),
      ...demands.where((demand) => !current(demand)),
    ];
  }
}

/// Your posts on the market.
final myPostsProvider = FutureProvider.autoDispose<List<FeedPost>>((ref) {
  ref.watch(sessionProvider.select((session) => session.value?.id));
  return ref.watch(demandsRepositoryProvider).posts();
});

/// Who is supplying one demand.
final demandSuppliesProvider = FutureProvider.autoDispose
    .family<List<Supply>, String>((ref, demandId) {
      ref.watch(sessionProvider.select((session) => session.value?.id));
      return ref.watch(demandsRepositoryProvider).supplies(demandId);
    });

/// Your products, asked for each time a demand is being added.
final myProductsProvider = FutureProvider.autoDispose<List<Product>>((ref) {
  ref.watch(sessionProvider.select((session) => session.value?.id));
  return ref.watch(demandsRepositoryProvider).products();
});

/// What an answered request or a new post can change.
void invalidateDemands(ProviderContainer container) => container
  ..invalidate(demandsProvider)
  ..invalidate(myPostsProvider)
  ..invalidate(demandSuppliesProvider);

final demandControllerProvider =
    NotifierProvider.autoDispose<DemandController, SendState>(
      DemandController.new,
    );

/// Adding a demand and putting it on the market.
class DemandController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  /// The new demand, or null with the reason in the state.
  Future<Demand?> create(CreateDemandRequest request) async {
    Demand? created;
    await _send((demands) async => created = await demands.create(request));
    return created;
  }

  /// True if it's on the market now.
  Future<bool> publish(String demandId, List<MarketRole> visibleTo) =>
      _send((demands) => demands.publish(demandId, visibleTo));

  /// True if it was saved.
  Future<bool> _send(
    Future<Object?> Function(DemandsRepository demands) send,
  ) async {
    if (state.busy) return false;
    state = const SendState(busy: true);
    // Kept in hand, so the lists are refreshed even if the screen is closed.
    final container = ref.container;
    AppFailure? failure;
    try {
      await send(ref.read(demandsRepositoryProvider));
    } on AppFailure catch (error) {
      failure = error;
    }
    // After a failure too: it may have arrived. Stays busy until the demands
    // are up to date.
    invalidateDemands(container);
    try {
      await container.read(demandsProvider.future);
    } on Object {
      // The screen shows why the demands couldn't be loaded.
    }
    if (ref.mounted) state = SendState(failure: failure);
    return failure == null;
  }
}
