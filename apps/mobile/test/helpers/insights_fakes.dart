import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/features/insights/data/insights_repository.dart';
import 'package:agrisync/features/weather/data/phone_position.dart';
import 'package:agrisync/features/weather/data/weather_repository.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:mocktail/mocktail.dart';

import 'market_fakes.dart';

class MockInsightsRepository extends Mock implements InsightsRepository {}

class MockWeatherRepository extends Mock implements WeatherRepository {}

/// The phone's position, without the phone.
class FakePosition implements PhonePosition {
  FakePosition({this.where, this.answer = PositionAnswer.allowed});

  ({double lat, double lng})? where;
  PositionAnswer answer;
  var asked = 0;

  @override
  Future<({double lat, double lng})?> ifAllowed({bool fresh = false}) async =>
      where;

  @override
  Future<PositionAnswer> ask() async {
    asked++;
    if (answer == PositionAnswer.allowed) where ??= (lat: 6.9, lng: 79.9);
    return answer;
  }

  @override
  Future<void> openSettings() async {}
}

/// Home's charts with nothing to show.
Override noCharts() {
  final insights = MockInsightsRepository();
  when(insights.market).thenAnswer((_) async => testInsights());
  when(insights.finance).thenAnswer((_) async => testFinance(empty: true));
  when(insights.stock).thenAnswer((_) async => []);
  when(insights.produce).thenAnswer((_) async => testProduce(empty: true));
  return insightsRepositoryProvider.overrideWithValue(insights);
}

/// No weather, as when the server has it switched off.
List<Override> noWeather({PhonePosition? position}) {
  final weather = MockWeatherRepository();
  when(
    () => weather.summary(
      lat: any(named: 'lat'),
      lng: any(named: 'lng'),
    ),
  ).thenAnswer((_) async => null);
  return [
    weatherRepositoryProvider.overrideWithValue(weather),
    phonePositionProvider.overrideWithValue(position ?? FakePosition()),
  ];
}

StockFinance testFinance({bool empty = false}) => StockFinance.fromJson({
  'totals': {
    'paid': 10000,
    'inStockValue': 4000,
    'usedCost': 3000,
    'onMarketCost': 1000,
    'soldCost': 1500,
    'revenue': 2000,
    'marketProfit': 500,
    'wasteCost': 500,
    'toPayAgreed': 1200,
    'toPayPending': 300,
    'unpricedIncoming': 0,
    'unpricedLots': 0,
  },
  'byProduct': empty
      ? <Object>[]
      : [
          {
            'received': 100,
            'paid': 10000,
            'inStock': 40,
            'inStockValue': 4000,
            'used': 30,
            'usedCost': 3000,
            'onMarket': 10,
            'onMarketCost': 1000,
            'sold': 15,
            'soldCost': 1500,
            'revenue': 2000,
            'marketProfit': 500,
            'wasted': 5,
            'wasteCost': 500,
            'productId': null,
            'product': 'Tomatoes',
            'category': null,
            'unit': 'kg',
            'lots': 1,
            'toPay': 0,
          },
        ],
  'lots': empty
      ? <Object>[]
      : [
          {
            'lotId': 'lot-1',
            'code': 'LOT-2030-0001',
            'productId': null,
            'product': 'Tomatoes',
            'category': null,
            'unit': 'kg',
            'supplierName': 'Sunil Perera',
            'stockedAt': '2030-03-05',
            'state': 'FRESH',
            'unitPrice': 100,
            'costKnown': true,
            'received': 100,
            'paid': 10000,
            'inStock': 40,
            'inStockValue': 4000,
            'used': 30,
            'usedCost': 3000,
            'onMarket': 10,
            'onMarketCost': 1000,
            'sold': 15,
            'soldCost': 1500,
            'revenue': 2000,
            'marketProfit': 500,
            'wasted': 5,
            'wasteCost': 500,
          },
        ],
  'incoming': <Object>[],
});

StockInsight testStockInsight({
  String product = 'Tomatoes',
  num wastePct = 5,
}) => StockInsight.fromJson({
  'productId': null,
  'product': product,
  'category': null,
  'unit': 'kg',
  'lots': 2,
  'received': 100,
  'inStock': 40,
  'used': 50,
  'discarded': 3,
  'expired': 2,
  'wastePct': wastePct,
  'avgShelfLifeDays': null,
  'avgDaysToDeplete': null,
  'incomingPending': 10,
  'incomingAgreed': 20,
  'lastStockedAt': null,
});

ProduceInsights testProduce({bool empty = false}) => ProduceInsights.fromJson({
  'products': empty
      ? <Object>[]
      : [
          {
            'product': 'Tomatoes',
            'unit': 'kg',
            'plans': 2,
            'growing': 1,
            'harvested': 1,
            'failed': 0,
            'atRisk': 1,
            'expected': 300,
            'committed': 120,
            'uncommitted': 180,
            'onMarket': 0,
            'harvestedQuantity': 50,
            'yieldPct': null,
            'nextHarvest': '2030-03-20',
          },
        ],
  'statuses': {
    'PLANNED': 1,
    'PLANTED': 0,
    'GROWING': 1,
    'HARVESTED': 1,
    'FAILED': 0,
  },
  'outlook': [
    {
      'weekStart': '2030-03-18',
      'items': empty
          ? <Object>[]
          : [
              {
                'product': 'Tomatoes',
                'unit': 'kg',
                'expected': 300,
                'committed': 120,
              },
            ],
    },
  ],
});

WeatherSummary testWeather({bool withDefault = true, bool here = false}) =>
    WeatherSummary.fromJson({
      'fetchedAt': '2030-03-05T08:30:00.000Z',
      'current': here
          ? {
              'id': null,
              'name': 'Current location',
              'isDefault': false,
              'latitude': 6.9,
              'longitude': 79.9,
              'now': _now(31, 'Sunny', 10),
            }
          : null,
      'locations': [
        if (withDefault)
          {
            'id': 'loc-1',
            'name': 'Home farm',
            'isDefault': true,
            'latitude': 7.2,
            'longitude': 80.6,
            'now': _now(24, 'Light rain', 60),
          },
        {
          'id': 'loc-2',
          'name': 'Market stall',
          'isDefault': false,
          'latitude': 6.9,
          'longitude': 79.8,
          'now': null,
        },
      ],
    });

Map<String, Object?> _now(num degrees, String description, num rain) => {
  'condition': 'RAIN',
  'description': description,
  'iconUri': null,
  'isDaytime': true,
  'temperature': degrees,
  'feelsLike': degrees,
  'humidity': 80,
  'rainChance': rain,
  'windKph': 10,
  'windDirection': 'SW',
};
