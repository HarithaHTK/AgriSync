import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/charts.dart';
import 'package:agrisync/core/widgets/detail_row.dart';
import 'package:agrisync/core/widgets/fact_panel.dart';
import 'package:agrisync/core/widgets/list_heading.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/insights/application/insights_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:material_ui/material_ui.dart';

/// How many products a chart shows. More don't fit across a phone.
const _top = 5;

/// The web portal home page's charts, below Home's to-do list: the same
/// sections, in the same order, for each role.
class HomeCharts extends ConsumerWidget {
  const HomeCharts({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final role = ref.watch(sessionProvider.select((s) => s.value?.role));
    const market = _MarketSection();
    const business = _BusinessSection();
    const stocks = _StockSection();
    final sections = switch (role) {
      Role.buyer => const <Widget>[business, stocks, market],
      Role.seller => const <Widget>[market, business, stocks],
      Role.supplier => const <Widget>[
        market,
        _ProduceSection(),
        business,
        stocks,
      ],
      _ => const <Widget>[],
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: sections,
    );
  }
}

/// A heading, then the section once its figures are in: loading rows while
/// they load, and the reason with a retry if they can't be.
class _Section<T> extends ConsumerWidget {
  const _Section({
    required this.title,
    required this.provider,
    required this.builder,
  });

  final String title;
  final ProviderListenable<AsyncValue<T>> provider;
  final List<Widget> Function(BuildContext context, T value) builder;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final value = ref.watch(provider);
    final data = value.value;
    final error = value.isLoading ? null : value.error;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ListHeading(title),
        if (data != null)
          ...builder(context, data)
        else if (error != null)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: Space.screen),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    AppFailure.from(error).messages(l10n).join('\n'),
                    style: AppText.small.copyWith(
                      color: context.colors.textMuted,
                    ),
                  ),
                ),
                TextButton(
                  onPressed: () => refreshCharts(
                    ProviderScope.containerOf(context, listen: false),
                  ),
                  child: Text(l10n.tryAgain),
                ),
              ],
            ),
          )
        else
          const LoadingRows(count: 1),
      ],
    );
  }
}

/// A section's figures, in from the edges like the charts.
class _Facts extends StatelessWidget {
  const _Facts({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: Space.screen),
    child: FactPanel(children: children),
  );
}

/// A card that says there's nothing to chart yet.
Widget _nothing(String message) => Builder(
  builder: (context) => Card(
    margin: const EdgeInsets.symmetric(
      horizontal: Space.screen,
      vertical: Space.sm,
    ),
    child: Padding(
      padding: const EdgeInsets.all(Space.lg),
      child: Text(
        message,
        style: AppText.body.copyWith(color: context.colors.textMuted),
      ),
    ),
  ),
);

class _MarketSection extends StatelessWidget {
  const _MarketSection();

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return _Section<MarketInsights>(
      title: l10n.chartsMarket,
      provider: marketChartsProvider,
      builder: (context, insights) {
        if (insights.products.isEmpty) {
          return [_nothing(l10n.chartsMarketEmpty)];
        }
        final format = context.format;
        final colors = context.colors.chart;
        final totals = insights.totals;
        final products = insights.products;

        // The most wanted, as on the web portal.
        final wanted = [...products.where((p) => p.needed > 0)]
          ..sort((a, b) => b.needed.compareTo(a.needed));
        final top = wanted.take(_top).toList();
        final demand = [
          ChartSeries(
            label: l10n.chartNeeded,
            color: colors.orange,
            values: [for (final p in top) p.needed],
          ),
          ChartSeries(
            label: l10n.chartForSaleNow,
            color: colors.green,
            values: [for (final p in top) p.forSale],
          ),
          ChartSeries(
            label: l10n.chartComing,
            color: colors.lightBlue,
            values: [for (final p in top) p.coming],
          ),
        ];

        int count(MarketProductInsightStatus status) =>
            products.where((p) => p.status == status).length;
        final balance = [
          ChartSeries(
            label: l10n.balanceShort,
            color: colors.red,
            values: [count(MarketProductInsightStatus.short)],
          ),
          ChartSeries(
            label: l10n.balanceCoveredLater,
            color: colors.yellow,
            values: [count(MarketProductInsightStatus.coveredLater)],
          ),
          ChartSeries(
            label: l10n.balanceCovered,
            color: colors.green,
            values: [count(MarketProductInsightStatus.covered)],
          ),
          ChartSeries(
            label: l10n.balanceSupplyOnly,
            color: colors.lightBlue,
            values: [count(MarketProductInsightStatus.noDemand)],
          ),
        ];

        // Weeks in the unit with the most volume, so units are never added
        // together, as on the web portal.
        final units = [...totals.byUnit]
          ..sort(
            (a, b) => (b.needed + b.forSale + b.coming).compareTo(
              a.needed + a.forSale + a.coming,
            ),
          );
        final unit = units.firstOrNull?.unit;
        num inUnit(List<MarketWeekLine> lines) => lines
            .where((line) => line.unit == unit)
            .fold<num>(0, (sum, line) => sum + line.quantity);
        final weeks = insights.weeks;
        final weekly = [
          ChartSeries(
            label: l10n.chartComing,
            color: colors.lightBlue,
            values: [for (final w in weeks) inUnit(w.coming)],
          ),
          ChartSeries(
            label: l10n.chartNeeded,
            color: colors.orange,
            values: [for (final w in weeks) inUnit(w.needed)],
          ),
        ];
        String weekLabel(MarketWeek week) =>
            format.shortDay(parseDay(week.weekStart));

        return [
          _Facts(
            children: [
              DetailRow(
                label: l10n.chartsProductsInDemand,
                value: '${totals.productsInDemand}',
              ),
              DetailRow(
                label: l10n.chartsShortOfSupply,
                value: '${totals.productsShort}',
              ),
              DetailRow(
                label: l10n.chartsOffersForSale,
                value: '${totals.offersForSale}',
              ),
              DetailRow(
                label: l10n.chartsOffersComing,
                value: '${totals.offersComing}',
              ),
            ],
          ),
          ChartCard(
            title: l10n.chartDemandVsSupply,
            takeaway: l10n.chartDemandVsSupplyHelp,
            empty: top.isEmpty ? l10n.chartDemandVsSupplyEmpty : null,
            chart: BarsChart(
              labels: [for (final p in top) p.product],
              series: demand,
            ),
            legend: demand,
            details: [
              for (final (i, p) in top.indexed)
                ChartDetail(
                  title: p.product,
                  values: [
                    for (final s in demand)
                      (s.label, format.quantity(s.values[i], p.unit)),
                  ],
                ),
            ],
          ),
          ChartCard(
            title: l10n.chartMarketBalance,
            takeaway: l10n.chartMarketBalanceHelp,
            chart: DoughnutChart(slices: balance),
            legend: balance,
            details: [
              for (final s in balance)
                ChartDetail(
                  title: s.label,
                  values: [(l10n.chartProductCount, '${s.values.single}')],
                ),
            ],
          ),
          ChartCard(
            title: l10n.chartWeekly,
            takeaway: unit == null ? null : l10n.chartWeeklyHelp(unit: unit),
            empty: unit == null || weeks.isEmpty ? l10n.chartWeeklyEmpty : null,
            chart: BarsChart(
              labels: [for (final w in weeks) weekLabel(w)],
              series: weekly,
            ),
            legend: weekly,
            details: [
              for (final (i, w) in weeks.indexed)
                ChartDetail(
                  title: l10n.chartWeekOf(day: weekLabel(w)),
                  values: [
                    for (final s in weekly)
                      (s.label, format.quantity(s.values[i], unit ?? '')),
                  ],
                ),
            ],
          ),
        ];
      },
    );
  }
}

class _ProduceSection extends StatelessWidget {
  const _ProduceSection();

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return _Section<ProduceInsights>(
      title: l10n.chartsProduce,
      provider: produceChartsProvider,
      builder: (context, insights) {
        if (insights.products.isEmpty) {
          return [_nothing(l10n.chartsProduceEmpty)];
        }
        final format = context.format;
        final colors = context.colors.chart;
        final statuses = insights.statuses;
        final products = insights.products;
        final atRisk = products.fold<num>(0, (n, p) => n + p.atRisk);
        final next =
            ([...products.where((p) => p.nextHarvest != null)]
                  ..sort((a, b) => a.nextHarvest!.compareTo(b.nextHarvest!)))
                .firstOrNull;

        final pipeline = products
            .where((p) => p.expected > 0 || p.harvestedQuantity > 0)
            .take(_top)
            .toList();
        final stages = [
          ChartSeries(
            label: l10n.chartSoldAhead,
            color: colors.green,
            values: [for (final p in pipeline) p.committed],
          ),
          ChartSeries(
            label: l10n.chartNotSoldYet,
            color: colors.yellow,
            values: [for (final p in pipeline) p.uncommitted],
          ),
          ChartSeries(
            label: l10n.chartHarvested,
            color: colors.blue,
            values: [for (final p in pipeline) p.harvestedQuantity],
          ),
        ];

        // The products with the most coming, each in its own unit.
        final outlook = insights.outlook;
        final coming = <(String, String), num>{};
        for (final week in outlook) {
          for (final item in week.items) {
            final key = (item.product, item.unit);
            coming[key] = (coming[key] ?? 0) + item.expected;
          }
        }
        final crops =
            ([...coming.entries]..sort((a, b) => b.value.compareTo(a.value)))
                .take(_top)
                .map((e) => e.key)
                .toList();
        final palette = colors.series;
        final harvests = [
          for (final (i, (product, unit)) in crops.indexed)
            ChartSeries(
              label: l10n.productInUnit(product: product, unit: unit),
              color: palette[i % palette.length],
              values: [
                for (final week in outlook)
                  week.items
                          .where(
                            (it) => it.product == product && it.unit == unit,
                          )
                          .firstOrNull
                          ?.expected ??
                      0,
              ],
            ),
        ];
        String weekLabel(ProduceOutlookWeek week) =>
            format.shortDay(parseDay(week.weekStart));

        return [
          _Facts(
            children: [
              DetailRow(
                label: l10n.chartsCropsGrowing,
                value:
                    '${statuses.planned + statuses.planted + statuses.growing}',
              ),
              DetailRow(label: l10n.chartsCropsAtRisk, value: '$atRisk'),
              DetailRow(
                label: l10n.chartsNextHarvest,
                value: next == null
                    ? l10n.chartsNone
                    : l10n.chartsNextHarvestValue(
                        product: next.product,
                        day: format.day(parseDay(next.nextHarvest!)),
                      ),
              ),
            ],
          ),
          ChartCard(
            title: l10n.chartPipeline,
            takeaway: l10n.chartPipelineHelp,
            empty: pipeline.isEmpty ? l10n.chartPipelineEmpty : null,
            chart: BarsChart(
              labels: [for (final p in pipeline) p.product],
              series: stages,
              stacked: true,
            ),
            legend: stages,
            details: [
              for (final (i, p) in pipeline.indexed)
                ChartDetail(
                  title: p.product,
                  values: [
                    for (final s in stages)
                      (s.label, format.quantity(s.values[i], p.unit)),
                  ],
                ),
            ],
          ),
          ChartCard(
            title: l10n.chartOutlook,
            takeaway: l10n.chartOutlookHelp,
            empty: crops.isEmpty ? l10n.chartOutlookEmpty : null,
            chart: BarsChart(
              labels: [for (final w in outlook) weekLabel(w)],
              series: harvests,
              stacked: true,
            ),
            legend: harvests,
            details: [
              for (final (i, w) in outlook.indexed)
                ChartDetail(
                  title: l10n.chartWeekOf(day: weekLabel(w)),
                  values: [
                    for (final (j, s) in harvests.indexed)
                      if (s.values[i] > 0)
                        (
                          crops[j].$1,
                          format.quantity(s.values[i], crops[j].$2),
                        ),
                  ],
                ),
            ],
          ),
        ];
      },
    );
  }
}

class _BusinessSection extends ConsumerWidget {
  const _BusinessSection();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final buyer =
        ref.watch(sessionProvider.select((s) => s.value?.role)) == Role.buyer;
    return _Section<StockFinance>(
      title: l10n.chartsBusiness,
      provider: financeChartsProvider,
      builder: (context, finance) {
        if (finance.lots.isEmpty && finance.incoming.isEmpty) {
          return [
            _nothing(
              buyer ? l10n.chartsBusinessEmptyBuyer : l10n.chartsBusinessEmpty,
            ),
          ];
        }
        final format = context.format;
        final colors = context.colors.chart;
        final totals = finance.totals;
        final top = ([
          ...finance.byProduct,
        ]..sort((a, b) => b.paid.compareTo(a.paid))).take(_top).toList();
        List<ChartSeries> buckets(List<StockFinanceProduct>? products) {
          ChartSeries bucket(
            String label,
            Color color,
            num total,
            num Function(StockFinanceProduct p) value,
          ) => ChartSeries(
            label: label,
            color: color,
            values: products == null
                ? [total]
                : [for (final p in products) value(p)],
          );
          return [
            bucket(
              l10n.chartInStock,
              colors.green,
              totals.inStockValue,
              (p) => p.inStockValue,
            ),
            bucket(
              l10n.chartUsed,
              colors.blue,
              totals.usedCost,
              (p) => p.usedCost,
            ),
            bucket(
              l10n.chartOnMarket,
              colors.yellow,
              totals.onMarketCost,
              (p) => p.onMarketCost,
            ),
            bucket(
              l10n.chartSold,
              colors.teal,
              totals.soldCost,
              (p) => p.soldCost,
            ),
            bucket(
              l10n.chartWasted,
              colors.red,
              totals.wasteCost,
              (p) => p.wasteCost,
            ),
          ];
        }

        final money = buckets(null);
        final spend = buckets(top);
        return [
          _Facts(
            children: [
              DetailRow(
                label: l10n.chartsPaid,
                value: format.money(totals.paid),
              ),
              DetailRow(
                label: l10n.chartsEarned,
                value: format.money(totals.revenue),
              ),
              DetailRow(
                label: l10n.chartsProfit,
                value: format.money(totals.marketProfit),
              ),
              DetailRow(
                label: l10n.chartsLostToWaste,
                value: format.money(totals.wasteCost),
              ),
              DetailRow(
                label: l10n.chartsToPay,
                value: format.money(totals.toPayAgreed + totals.toPayPending),
              ),
            ],
          ),
          ChartCard(
            title: l10n.chartMoney,
            takeaway: l10n.chartMoneyHelp,
            empty: totals.paid > 0 ? null : l10n.chartMoneyEmpty,
            chart: DoughnutChart(slices: money),
            legend: money,
            details: [
              for (final s in money)
                ChartDetail(
                  title: s.label,
                  values: [(l10n.chartAmount, format.money(s.values.single))],
                ),
            ],
          ),
          ChartCard(
            title: l10n.chartSpend,
            takeaway: l10n.chartSpendHelp,
            empty: top.isEmpty ? l10n.chartSpendEmpty : null,
            chart: BarsChart(
              labels: [for (final p in top) p.product],
              series: spend,
              stacked: true,
            ),
            legend: spend,
            details: [
              for (final (i, p) in top.indexed)
                ChartDetail(
                  title: p.product,
                  values: [
                    (l10n.chartPaid, format.money(p.paid)),
                    for (final s in spend) (s.label, format.money(s.values[i])),
                  ],
                ),
            ],
          ),
        ];
      },
    );
  }
}

class _StockSection extends StatelessWidget {
  const _StockSection();

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return _Section<List<StockInsight>>(
      title: l10n.chartsStocks,
      provider: stockChartsProvider,
      builder: (context, insights) {
        if (insights.isEmpty) return [_nothing(l10n.chartsStocksEmpty)];
        final format = context.format;
        final colors = context.colors.chart;
        num incoming(StockInsight p) => p.incomingAgreed + p.incomingPending;
        final top =
            ([...insights]..sort(
                  (a, b) => (b.received + incoming(b)).compareTo(
                    a.received + incoming(a),
                  ),
                ))
                .take(_top)
                .toList();
        final wasteful =
            ([...insights.where((p) => p.wastePct > 0)]
                  ..sort((a, b) => b.wastePct.compareTo(a.wastePct)))
                .take(_top)
                .toList();
        final uses = [
          ChartSeries(
            label: l10n.chartInStock,
            color: colors.green,
            values: [for (final p in top) p.inStock],
          ),
          ChartSeries(
            label: l10n.chartUsed,
            color: colors.blue,
            values: [for (final p in top) p.used],
          ),
          ChartSeries(
            label: l10n.chartWasted,
            color: colors.red,
            values: [for (final p in top) p.discarded + p.expired],
          ),
          ChartSeries(
            label: l10n.chartIncoming,
            color: colors.lightBlue,
            values: [for (final p in top) incoming(p)],
          ),
        ];
        final waste = [
          ChartSeries(
            label: l10n.chartWasted,
            color: colors.red,
            values: [for (final p in wasteful) p.wastePct],
          ),
        ];
        return [
          ChartCard(
            title: l10n.chartStockByProduct,
            takeaway: l10n.chartStockByProductHelp,
            chart: BarsChart(
              labels: [for (final p in top) p.product],
              series: uses,
              stacked: true,
            ),
            legend: uses,
            details: [
              for (final (i, p) in top.indexed)
                ChartDetail(
                  title: p.product,
                  values: [
                    for (final s in uses)
                      (s.label, format.quantity(s.values[i], p.unit)),
                  ],
                ),
            ],
          ),
          ChartCard(
            title: l10n.chartWaste,
            takeaway: l10n.chartWasteHelp,
            empty: wasteful.isEmpty ? l10n.chartWasteEmpty : null,
            chart: BarsChart(
              labels: [for (final p in wasteful) p.product],
              series: waste,
            ),
            details: [
              for (final p in wasteful)
                ChartDetail(
                  title: p.product,
                  values: [
                    (l10n.chartWasted, l10n.chartPercent(percent: p.wastePct)),
                  ],
                ),
            ],
          ),
        ];
      },
    );
  }
}
