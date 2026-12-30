import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NewsSection } from '../../components/news-section/news-section';

@Component({
  selector: 'app-home',
  imports: [RouterLink, NewsSection],
  templateUrl: './home.html',
  styleUrl: './home.scss'
})
export class Home {

}
