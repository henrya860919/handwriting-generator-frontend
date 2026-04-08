import { createRouter, createWebHistory } from 'vue-router'
import HomePage from '@/pages/HomePage.vue'
import PreviewPage from '@/pages/PreviewPage.vue'
import ProjectListPage from '@/pages/ProjectListPage.vue'
import WritingPage from '@/pages/WritingPage.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomePage },
    { path: '/projects', name: 'projects', component: ProjectListPage },
    { path: '/project/:token', name: 'project', component: WritingPage, props: true },
    { path: '/project/:token/preview', name: 'preview', component: PreviewPage, props: true },
  ],
})

export default router
