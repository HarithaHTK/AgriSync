import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/order_state.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/features/demands/application/demands_controller.dart';
import 'package:agrisync/features/demands/data/demands_repository.dart';
import 'package:agrisync/features/market/application/request_target.dart';
import 'package:agrisync/features/market/data/market_repository.dart';
import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart' show DateUtils;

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

/// What produce in this unit could go to: your demands if you buy, your orders
/// and your own stock if you sell. Those for the same product come first, then
/// by day. Fetched each time the form is opened.
final requestTargetsProvider = FutureProvider.autoDispose
    .family<List<RequestTarget>, ({String product, String unit})>((
      ref,
      offer,
    ) async {
      final role = ref.watch(
        sessionProvider.select((session) => session.value?.role),
      );
      ref.watch(sessionProvider.select((session) => session.value?.id));

      final product = offer.product.toLowerCase();
      int other(RequestTarget target) =>
          target.product?.toLowerCase() == product ? 0 : 1;
      List<RequestTarget> sorted(Iterable<RequestTarget> targets) =>
          targets.toList()..sort((a, b) {
            final byProduct = other(a).compareTo(other(b));
            return byProduct != 0 ? byProduct : a.day!.compareTo(b.day!);
          });

      if (role == Role.buyer) {
        final demands = await ref.watch(demandsRepositoryProvider).list();
        final today = DateUtils.dateOnly(DateTime.now());
        return sorted(
          demands
              .where(
                (demand) =>
                    demand.unit == offer.unit &&
                    !parseDay(demand.periodEnd).isBefore(today),
              )
              .expand(
                (demand) => demand.portions.isEmpty
                    ? [DemandTarget(demand)]
                    : [
                        for (final portion in demand.portions)
                          DemandTarget(demand, portion),
                      ],
              )
              .where((target) => target.needed > 0),
        );
      }

      final orders = await ref.watch(ordersRepositoryProvider).list();
      return [
        ...sorted(
          orders
              .where(
                (order) =>
                    isOpenOrder(order) &&
                    !isUnwanted(order) &&
                    order.unassigned > 0 &&
                    order.unit == offer.unit,
              )
              .map(OrderTarget.new),
        ),
        const StockTarget(),
      ];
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
      // After a failure too: the offer, order or demand may have changed, or
      // a timed out send may have arrived.
      container
        ..invalidate(marketOffersProvider)
        ..invalidate(myOfferRequestsProvider)
        ..invalidate(requestTargetsProvider)
        ..invalidate(demandsProvider);
    }
  }
}
