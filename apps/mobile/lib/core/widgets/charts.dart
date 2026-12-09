import 'dart:async';
import 'dart:math' as math;

import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/detail_row.dart';
import 'package:agrisync/core/widgets/fact_panel.dart';
import 'package:agrisync/core/widgets/list_heading.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:fl_chart/fl_chart.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

/// One set of values in a chart, one value per bar group or slice.
@immutable
class ChartSeries {
  const ChartSeries({
    required this.label,
    required this.color,
    required this.values,
  });

  final String label;
  final Color color;
  final List<num> values;
}

/// One part of a chart's numbers sheet: a bar group or a slice, and its
/// values in words, such as ("Needed", "200 kg").
@immutable
class ChartDetail {
  const ChartDetail({required this.title, required this.values});

  final String title;
  final List<(String label, String value)> values;
}

/// A chart in a card: its title, a sentence on how to read it, the chart and
/// its legend. "Numbers" opens the exact values, because a chart on a phone
/// is too small to point at.
class ChartCard extends StatelessWidget {
  const ChartCard({
    required this.title,
    required this.chart,
    required this.details,
    this.takeaway,
    this.legend = const [],
    this.empty,
    super.key,
  });

  final String title;

  /// How to read it. Null to leave out.
  final String? takeaway;

  final Widget chart;
  final List<ChartSeries> legend;
  final List<ChartDetail> details;

  /// Shown instead of the chart when there is nothing to draw.
  final String? empty;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final colors = context.colors;
    final empty = this.empty;
    return Card(
      margin: const EdgeInsets.symmetric(
        horizontal: Space.screen,
        vertical: Space.sm,
      ),
      child: Padding(
        padding: const EdgeInsets.all(Space.lg),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: Space.md,
          children: [
            Row(
              children: [
                Expanded(child: Text(title, style: AppText.heading)),
                if (empty == null)
                  TextButton(
                    onPressed: () => unawaited(_showNumbers(context)),
                    child: Text(l10n.chartNumbers),
                  ),
              ],
            ),
            if (takeaway case final takeaway? when empty == null)
              Text(
                takeaway,
                style: AppText.small.copyWith(color: colors.textMuted),
              ),
            if (empty != null)
              Text(empty, style: AppText.body.copyWith(color: colors.textMuted))
            else ...[
              // The numbers are in the sheet, read out from there.
              ExcludeSemantics(child: chart),
              if (legend.isNotEmpty) ChartLegend(legend),
            ],
          ],
        ),
      ),
    );
  }

  Future<void> _showNumbers(BuildContext context) => showModalBottomSheet<void>(
    context: context,
    useRootNavigator: true,
    isScrollControlled: true,
    useSafeArea: true,
    showDragHandle: true,
    builder: (context) => DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.6,
      maxChildSize: 0.9,
      builder: (context, scroll) => ListView(
        controller: scroll,
        padding: const EdgeInsets.only(bottom: Space.xl),
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: Space.screen),
            child: Text(title, style: AppText.title),
          ),
          for (final detail in details) ...[
            ListHeading(detail.title),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: Space.screen),
              child: FactPanel(
                children: [
                  for (final (label, value) in detail.values)
                    DetailRow(label: label, value: value),
                ],
              ),
            ),
          ],
        ],
      ),
    ),
  );
}

/// What each colour in a chart is.
class ChartLegend extends StatelessWidget {
  const ChartLegend(this.series, {super.key});

  final List<ChartSeries> series;

  @override
  Widget build(BuildContext context) => Wrap(
    spacing: Space.lg,
    runSpacing: Space.xs,
    children: [
      for (final item in series)
        Row(
          mainAxisSize: MainAxisSize.min,
          spacing: Space.sm,
          children: [
            DecoratedBox(
              decoration: BoxDecoration(
                color: item.color,
                borderRadius: Corners.mark,
              ),
              child: const SizedBox.square(dimension: Sizes.legendMark),
            ),
            Flexible(child: Text(item.label, style: AppText.small)),
          ],
        ),
    ],
  );
}

/// Bars for each label, side by side or [stacked], with a scale on the left.
class BarsChart extends StatelessWidget {
  const BarsChart({
    required this.labels,
    required this.series,
    this.stacked = false,
    super.key,
  });

  /// Under each group of bars. Long ones are cut short; the numbers sheet has
  /// them in full.
  final List<String> labels;
  final List<ChartSeries> series;
  final bool stacked;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final muted = AppText.small.copyWith(color: colors.textMuted);
    final compact = NumberFormat.compact(
      locale: Localizations.localeOf(context).toString(),
    );
    return SizedBox(
      height: Sizes.chart,
      child: LayoutBuilder(
        builder: (context, constraints) {
          // What's left for the bars beside the scale.
          final group = (constraints.maxWidth - _scale) / labels.length;
          final rod = stacked
              ? math.min(group * 0.5, Sizes.barMax)
              : math.min(group * 0.7 / series.length, Sizes.barMax);
          return BarChart(
            BarChartData(
              alignment: BarChartAlignment.spaceAround,
              barTouchData: BarTouchData(enabled: false),
              borderData: FlBorderData(show: false),
              gridData: FlGridData(
                drawVerticalLine: false,
                getDrawingHorizontalLine: (_) =>
                    FlLine(color: colors.chart.grid, strokeWidth: 1),
              ),
              titlesData: FlTitlesData(
                topTitles: const AxisTitles(),
                rightTitles: const AxisTitles(),
                leftTitles: AxisTitles(
                  sideTitles: SideTitles(
                    showTitles: true,
                    reservedSize: _scale,
                    getTitlesWidget: (value, meta) => SideTitleWidget(
                      meta: meta,
                      // Large text shrinks to the scale's width.
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(compact.format(value), style: muted),
                      ),
                    ),
                  ),
                ),
                bottomTitles: AxisTitles(
                  sideTitles: SideTitles(
                    showTitles: true,
                    reservedSize: Space.xl + Space.xs,
                    getTitlesWidget: (value, meta) => SideTitleWidget(
                      meta: meta,
                      child: SizedBox(
                        width: group,
                        height: Space.xl,
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          child: ConstrainedBox(
                            constraints: BoxConstraints(maxWidth: group),
                            child: Text(
                              labels[value.toInt()],
                              style: muted,
                              textAlign: TextAlign.center,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              barGroups: [
                for (var i = 0; i < labels.length; i++)
                  BarChartGroupData(
                    x: i,
                    barsSpace: Space.xs / 2,
                    barRods: stacked
                        ? [_stack(i, rod)]
                        : [
                            for (final s in series)
                              BarChartRodData(
                                toY: s.values[i].toDouble(),
                                color: s.color,
                                width: rod,
                                borderRadius: _top,
                              ),
                          ],
                  ),
              ],
            ),
          );
        },
      ),
    );
  }

  /// Every series of group [i] in one bar, the first at the bottom.
  BarChartRodData _stack(int i, double width) {
    final items = <BarChartRodStackItem>[];
    var from = 0.0;
    for (final s in series) {
      final to = from + s.values[i].toDouble();
      items.add(BarChartRodStackItem(from, to, s.color));
      from = to;
    }
    return BarChartRodData(
      toY: from,
      width: width,
      rodStackItems: items,
      borderRadius: _top,
      color: series.first.color,
    );
  }

  static const double _scale = Space.xxl + Space.sm;
  static const _top = BorderRadius.vertical(top: Radius.circular(Space.xs));
}

/// A ring split by [slices]: one value each, in the series' colours.
class DoughnutChart extends StatelessWidget {
  const DoughnutChart({required this.slices, super.key});

  /// One value per series.
  final List<ChartSeries> slices;

  @override
  Widget build(BuildContext context) => SizedBox(
    height: Sizes.doughnut,
    child: PieChart(
      PieChartData(
        pieTouchData: PieTouchData(enabled: false),
        sectionsSpace: Space.xs / 2,
        centerSpaceRadius: Sizes.doughnut / 4,
        sections: [
          for (final slice in slices)
            if (slice.values.single > 0)
              PieChartSectionData(
                value: slice.values.single.toDouble(),
                color: slice.color,
                radius: Sizes.doughnut / 5,
                showTitle: false,
              ),
        ],
      ),
    ),
  );
}
