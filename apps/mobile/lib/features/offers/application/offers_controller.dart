import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/offers/data/offers_repository.dart';
import 'package:agrisync/features/produce_plans/application/produce_plans_controller.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Your offers, as the server orders them.
final myOffersProvider = AsyncNotifierProvider<MyOffers, List<ProduceOffer>>(
  MyOffers.new,
);

class MyOffers extends AsyncNotifier<List<ProduceOffer>> {
  @override
  Future<List<ProduceOffer>> build() {
    // Loaded again for the next person who signs in.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    return ref.watch(offersRepositoryProvider).mine();
  }
}

/// A crop shows its offers, so both are out of date after a write.
void _invalidate(ProviderContainer container) => container
  ..invalidate(myOffersProvider)
  ..invalidate(producePlansProvider);

final offerUpdateControllerProvider =
    NotifierProvider.autoDispose<OfferUpdateController, SendState>(
      OfferUpdateController.new,
    );

/// Changes one of your offers: its terms, or whether it is on the market.
class OfferUpdateController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  /// True if it was saved.
  Future<bool> save(String id, UpdateProduceOfferRequest request) async {
    if (state.busy) return false;
    state = const SendState(busy: true);
    // Kept in hand, so the list is refreshed even if the screen is closed.
    final container = ref.container;
    AppFailure? failure;
    try {
      await ref.read(offersRepositoryProvider).update(id, request);
    } on AppFailure catch (error) {
      failure = error;
    }
    // After a failure too: requests may have changed it. Stays busy until the
    // offer is up to date, so the same action can't be sent twice.
    _invalidate(container);
    try {
      await container.read(myOffersProvider.future);
    } on Object {
      // The screen shows why the offers couldn't be loaded.
    }
    if (ref.mounted) state = SendState(failure: failure);
    return failure == null;
  }
}

/// How putting a crop on sale ended.
sealed class SellOutcome {
  const SellOutcome();
}

final class SellListed extends SellOutcome {
  const SellListed();
}

/// The offer is saved but didn't reach the market. Sending the form again
/// would make a second one, so the offer is added from its own screen.
final class SellSavedOffMarket extends SellOutcome {
  const SellSavedOffMarket(this.offerId, this.failure);

  final String offerId;
  final AppFailure failure;
}

/// The reason is in the controller's state.
final class SellNotSaved extends SellOutcome {
  const SellNotSaved();
}

final sellControllerProvider =
    NotifierProvider.autoDispose<SellController, SendState>(SellController.new);

class SellController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  /// Saves the offer, then puts it on the market for [visibleTo].
  Future<SellOutcome> sell(
    CreateProduceOfferRequest offer,
    List<MarketRole> visibleTo,
  ) async {
    if (state.busy) return const SellNotSaved();
    state = const SendState(busy: true);
    final container = ref.container;
    final repository = ref.read(offersRepositoryProvider);
    try {
      final String id;
      try {
        id = (await repository.create(offer)).id;
      } on AppFailure catch (failure) {
        if (ref.mounted) state = SendState(failure: failure);
        return const SellNotSaved();
      }
      try {
        await repository.update(
          id,
          UpdateProduceOfferRequest(
            status: MarketOfferStatus.open,
            visibleTo: visibleTo,
          ),
        );
      } on AppFailure catch (failure) {
        if (ref.mounted) state = const SendState();
        return SellSavedOffMarket(id, failure);
      }
      if (ref.mounted) state = const SendState();
      return const SellListed();
    } finally {
      // After a failure too: a timed out send may have arrived.
      _invalidate(container);
    }
  }
}
