import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  NEWS_CHECKED_ON,
  NEWS_ITEMS,
  formatNewsDate,
  newsArtwork,
} from '../../shared/news.data';

// Static on purpose: injecting PokemonService here would start catalog traffic on /home.
@Component({
  selector: 'app-news-section',
  imports: [RouterLink],
  templateUrl: './news-section.html',
  styleUrl: './news-section.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewsSection {
  readonly news = NEWS_ITEMS.map((item) => ({
    ...item,
    artwork: newsArtwork(item),
  }));
  readonly checkedOn = NEWS_CHECKED_ON;
  readonly checkedOnLabel = formatNewsDate(NEWS_CHECKED_ON);
}
