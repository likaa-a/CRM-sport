import { render,screen,fireEvent,waitFor } from '@testing-library/react';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { describe,it,expect,vi } from 'vitest';
import { Form,Table,Pagination,Button,QueryState } from './ui';
import { money,day } from './config';
function wrapper({children}:{children:React.ReactNode}){return <QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>{children}</QueryClientProvider>}
describe('Формы и таблицы',()=>{
 it('не отправляет обязательное пустое поле и показывает ошибку',async()=>{const submit=vi.fn();render(<Form fields={[{key:'name',label:'ФИО',required:true}]} onSubmit={submit}/>,{wrapper});fireEvent.click(screen.getByRole('button',{name:'Сохранить'}));expect(await screen.findByText('Заполните это поле')).toBeVisible();expect(submit).not.toHaveBeenCalled()});
 it('отправляет введённые данные',async()=>{const submit=vi.fn();render(<Form fields={[{key:'name',label:'Имя',required:true}]} onSubmit={submit}/>,{wrapper});fireEvent.change(screen.getByLabelText(/Имя/),{target:{value:'Артём'}});fireEvent.click(screen.getByRole('button',{name:'Сохранить'}));await waitFor(()=>expect(submit).toHaveBeenCalledWith({name:'Артём'}))});
 it('проверяет адрес почты',async()=>{render(<Form fields={[{key:'email',label:'Почта',type:'email'}]} onSubmit={vi.fn()}/>,{wrapper});fireEvent.change(screen.getByLabelText('Почта'),{target:{value:'bad'}});fireEvent.click(screen.getByRole('button',{name:'Сохранить'}));expect(await screen.findByText('Проверьте адрес почты')).toBeVisible()});
 it('открывает карточку из таблицы',()=>{const open=vi.fn();const row={id:'1',name:'Артём'};render(<Table rows={[row]} columns={['name']} onOpen={open}/>);fireEvent.click(screen.getByText('Артём'));expect(open).toHaveBeenCalledWith(row)});
 it('пагинация соблюдает границы',()=>{const change=vi.fn();render(<Pagination page={1} total={21} onChange={change}/>);expect(screen.getByLabelText('Предыдущая страница')).toBeDisabled();fireEvent.click(screen.getByLabelText('Следующая страница'));expect(change).toHaveBeenCalledWith(2)});
 it('блокирует кнопку во время сохранения',()=>{render(<Button loading>Сохранить</Button>);expect(screen.getByRole('button')).toBeDisabled();expect(screen.getByRole('button')).toHaveAttribute('aria-busy','true')});
 it('показывает загрузку и повтор ошибки',()=>{const refetch=vi.fn();const {rerender}=render(<QueryState query={{isPending:true}}>Данные</QueryState>);expect(screen.getByRole('status')).toBeVisible();rerender(<QueryState query={{isError:true,error:new Error('Нет связи'),refetch}}>Данные</QueryState>);fireEvent.click(screen.getByRole('button',{name:'Повторить'}));expect(refetch).toHaveBeenCalled()});
 it('форматирует рубли и русскую дату',()=>{expect(money('4800')).toContain('4');expect(money('4800')).toContain('₽');expect(money('4800.55')).toContain(',55');expect(day('2026-12-17')).toBe('17.12.2026')});
});
