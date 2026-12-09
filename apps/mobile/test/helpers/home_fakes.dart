import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/features/home/data/home_repository.dart';
import 'package:agrisync/features/weather/data/phone_position.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:mocktail/mocktail.dart';

import 'assistant_fakes.dart';
import 'insights_fakes.dart';

class MockHomeRepository extends Mock implements HomeRepository {}

/// Home with nothing in it but what is given. [totals] is for sections with
/// more than the server sends.
HomeSummary testHome({
  List<HomeAlert> alerts = const [],
  List<SellerOrder> atRisk = const [],
  List<OfferRequest> deals = const [],
  List<HomeRequest> requests = const [],
  List<SellerOrder> due = const [],
  List<HomeHarvest> harvests = const [],
  List<StockLot> lots = const [],
  List<MarketProductInsight> needs = const [],
  Map<String, int> totals = const {},
}) {
  int total(String section, List<Object> items) =>
      totals[section] ?? items.length;
  return HomeSummary(
    alerts: HomeAlerts(items: alerts, total: total('alerts', alerts)),
    ordersAtRisk: HomeOrders(items: atRisk, total: atRisk.length),
    dealsAtRisk: HomeDeals(items: deals, total: total('deals', deals)),
    requestsToAnswer: HomeRequests(
      items: requests,
      total: total('requests', requests),
    ),
    ordersDue: HomeOrders(items: due, total: total('due', due)),
    harvests: HomeHarvests(items: harvests, total: total('harvests', harvests)),
    lotsToCheck: HomeLots(items: lots, total: total('lots', lots)),
    needs: HomeNeeds(items: needs, total: total('needs', needs)),
  );
}

HomeAlert testAlert({
  String kind = 'FLOOD',
  String place = 'Home farm',
  String? severity,
  String? river,
  num? rainMm,
}) => HomeAlert.fromJson({
  'kind': kind,
  'place': place,
  'date': '2030-03-04',
  'severity': severity,
  'river': river,
  'rainMm': rainMm,
});

MarketProductInsight testShortage({String product = 'Okra'}) =>
    MarketProductInsight.fromJson({
      'product': product,
      'category': null,
      'unit': 'kg',
      'needed': 60,
      'arranged': 0,
      'posts': 1,
      'requesters': 1,
      'neededBy': '2030-03-04',
      'forSale': 0,
      'offers': 0,
      'sellers': 0,
      'price': null,
      'forSaleBy': {'producers': 0, 'sellers': 0, 'buyers': 0},
      'coming': 0,
      'comingFromProducers': 0,
      'nextFrom': null,
      'balance': -60,
      'status': 'SHORT',
    });

/// Home with nothing to do, no AI, no charts and no weather.
List<Override> quietHome({PhonePosition? position}) {
  final home = MockHomeRepository();
  when(home.summary).thenAnswer((_) async => testHome());
  return [
    homeRepositoryProvider.overrideWithValue(home),
    noAssistant(),
    noCharts(),
    ...noWeather(position: position),
  ];
}
