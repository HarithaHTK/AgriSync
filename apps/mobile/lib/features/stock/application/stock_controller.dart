import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/offers/application/offers_controller.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Your lots with something left, as the server orders them.
final lotsProvider = AsyncNotifierProvider<Lots, List<StockLot>>(Lots.new);

class Lots extends AsyncNotifier<List<StockLot>> {
  @override
  Future<List<StockLot>> build() {
    // Loaded again for the next person who signs in.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    return ref.watch(stockRepositoryProvider).lots();
  }
}

/// Lots with nothing left, only asked for when one of them is opened.
final usedLotsProvider = FutureProvider.autoDispose<List<StockLot>>((ref) {
  ref.watch(sessionProvider.select((session) => session.value?.id));
  return ref.watch(stockRepositoryProvider).lots(used: true);
});

/// The list that has the lot with this id: the lots in stock, or those used
/// up.
final lotListProvider = FutureProvider.autoDispose
    .family<List<StockLot>, String>((ref, id) async {
      final inStock = await ref.watch(lotsProvider.future);
      if (inStock.any((lot) => lot.id == id)) return inStock;
      return ref.watch(usedLotsProvider.future);
    });

/// Stock released to your needs, for a buyer's Released tab.
final allocationsProvider = FutureProvider<List<StockAllocation>>((ref) {
  ref.watch(sessionProvider.select((session) => session.value?.id));
  return ref.watch(stockRepositoryProvider).allocations();
});

/// What you wasted, for the Waste tab.
final wasteProvider = FutureProvider<List<WasteRecord>>((ref) {
  ref.watch(sessionProvider.select((session) => session.value?.id));
  return ref.watch(stockRepositoryProvider).waste();
});

/// Fetches the lots again.
void _invalidate(ProviderContainer container) => container
  ..invalidate(lotsProvider)
  ..invalidate(usedLotsProvider)
  ..invalidate(wasteProvider);

final findLotControllerProvider =
    NotifierProvider.autoDispose<FindLotController, SendState>(
      FindLotController.new,
    );

/// Finding a lot by the code written on the stock.
class FindLotController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  /// The lot's id, or null with the reason in the state.
  Future<String?> find(String code) async {
    if (state.busy) return null;
    state = const SendState(busy: true);
    final container = ref.container;
    try {
      final lot = await ref.read(stockRepositoryProvider).findByCode(code);
      // The lot may be newer than the lists on the phone.
      _invalidate(container);
      if (ref.mounted) state = const SendState();
      return lot.id;
    } on AppFailure catch (failure) {
      if (ref.mounted) state = SendState(failure: failure);
      return null;
    }
  }
}

final lotControllerProvider =
    NotifierProvider.autoDispose<LotController, SendState>(LotController.new);

/// Inspecting, selling and discarding a lot.
class LotController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  Future<bool> inspect(String id, InspectStockLotRequest request) =>
      _send((stock) => stock.inspect(id, request));

  Future<bool> sell(String id, SellStockRequest request) =>
      _send((stock) => stock.sell(id, request));

  Future<bool> discard(String id, DiscardStockRequest request) =>
      _send((stock) => stock.discard(id, request));

  Future<bool> wasteAll(String id, String reason) =>
      _send((stock) => stock.wasteAll(id, reason));

  /// True if it was saved.
  Future<bool> _send(Future<void> Function(StockRepository stock) send) async {
    if (state.busy) return false;
    state = const SendState(busy: true);
    // Kept in hand, so the lots are refreshed even if the screen is closed.
    final container = ref.container;
    AppFailure? failure;
    try {
      await send(ref.read(stockRepositoryProvider));
    } on AppFailure catch (error) {
      failure = error;
    }
    // After a failure too: the lot may have changed. Selling and discarding
    // also change offers. Stays busy until the lots are up to date, so the
    // same stock can't be sent twice.
    _invalidate(container);
    container.invalidate(myOffersProvider);
    try {
      await container.read(lotsProvider.future);
    } on Object {
      // The screen shows why the lots couldn't be loaded.
    }
    if (ref.mounted) state = SendState(failure: failure);
    return failure == null;
  }
}
