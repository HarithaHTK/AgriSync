import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/order_state.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/market/data/market_repository.dart';
import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The produce on the market that can still be requested.
final marketOffersProvider =
    AsyncNotifierProvider<MarketOffers, List<ProduceOffer>>(MarketOffers.new);

class MarketOffers extends AsyncNotifier<List<ProduceOffer>> {
  @override
  Future<List<ProduceOffer>> build() async {
    // Loaded again for the next person who signs in.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    final offers = await ref.watch(marketRepositoryProvider).openOffers();
    return [...offers.where((offer) => !offer.expired)];
  }
}

/// Your requests for produce that are awaiting review, by offer.
///
/// Only an extra on the market screens, like the one for needs.
final pendingOfferRequestsProvider = Provider<Map<String, List<OfferRequest>>>((
  ref,
) {
  final byOffer = <String, List<OfferRequest>>{};
  for (final request
      in ref.watch(myOfferRequestsProvider).value ?? const <OfferRequest>[]) {
    final offerId = request.offerId;
    if (request.status == OfferRequestStatus.pending && offerId != null) {
      (byOffer[offerId] ??= []).add(request);
    }
  }
  return byOffer;
});

/// Your orders that produce in this unit could go to: those of the same product
/// first, then by delivery day. Fetched each time the form is opened.
final ordersToSourceProvider = FutureProvider.autoDispose
    .family<List<SellerOrder>, ({String product, String unit})>((
      ref,
      offer,
    ) async {
      ref.watch(sessionProvider.select((session) => session.value?.id));
      final orders = await ref.watch(ordersRepositoryProvider).list();
      final product = offer.product.toLowerCase();
      int other(SellerOrder order) =>
          order.product.toLowerCase() == product ? 0 : 1;
      return orders
          .where(
            (order) =>
                isOpenOrder(order) &&
                !isUnwanted(order) &&
                order.unassigned > 0 &&
                order.unit == offer.unit,
          )
          .toList()
        ..sort((a, b) {
          final byProduct = other(a).compareTo(other(b));
          return byProduct != 0 ? byProduct : a.date.compareTo(b.date);
        });
    });

final requestProduceControllerProvider =
    NotifierProvider.autoDispose<RequestProduceController, SendState>(
      RequestProduceController.new,
    );

class RequestProduceController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  /// True if the request was sent.
  Future<bool> send(SendOfferRequestRequest request) async {
    if (state.busy) return false;
    state = const SendState(busy: true);
    // Kept in hand, so the lists are refreshed even if the screen is closed.
    final container = ref.container;
    try {
      await ref.read(marketRepositoryProvider).requestProduce(request);
      if (ref.mounted) state = const SendState();
      return true;
    } on AppFailure catch (failure) {
      if (ref.mounted) state = SendState(failure: failure);
      return false;
    } finally {
      // After a failure too: the offer or the order may have changed, or a
      // timed out send may have arrived.
      container
        ..invalidate(marketOffersProvider)
        ..invalidate(myOfferRequestsProvider)
        ..invalidate(ordersToSourceProvider);
    }
  }
}
